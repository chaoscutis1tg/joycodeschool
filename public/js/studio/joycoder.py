# JoyCoder Game SDK (Python) – chạy trong Pyodide Web Worker.
# Vòng lặp game do JoyRuntime (JavaScript) giữ; mã của học sinh chỉ đăng ký các hàm xử lý sự kiện.
import random as _random

STAGE_W = 480
STAGE_H = 360

__all__ = [
    "on_start", "on_key", "on_click", "on_collide", "on_frame", "every", "after",
    "add_score", "get_score", "set_score", "lose_life", "get_lives", "set_lives",
    "game_over", "win", "play_sound", "key_pressed", "random_x", "random_y",
    "STAGE_W", "STAGE_H", "Sprite",
]

_ops = []
_handlers = {}
_sprites = {}
_state = {"score": 0, "lives": 3, "keys": [], "clone_n": 0}
_FIELDS = ("x", "y", "vx", "vy", "size", "angle", "costume", "visible", "bounce", "keep_inside")


def _reset():
    global _ops, _handlers, _sprites
    _ops = []
    _handlers = {"start": [], "key": [], "click": [], "collide": [], "frame": [], "every": [], "after": []}
    _sprites = {}
    _state.update({"score": 0, "lives": 3, "keys": [], "clone_n": 0})


class Sprite:
    """Một nhân vật trên sân khấu. Đổi x, y, size... là nhân vật thay đổi ngay."""

    def __init__(self, sid, name, data):
        d = object.__getattribute__(self, "__dict__")
        d["_id"] = sid
        d["_name"] = name
        d["_w"] = data.get("w", 48)
        d["_h"] = data.get("h", 48)
        for f in _FIELDS:
            d[f] = data.get(f)

    def _load(self, data):
        d = self.__dict__
        for f in _FIELDS:
            if f in data:
                d[f] = data[f]
        d["_w"] = data.get("w", d["_w"])
        d["_h"] = data.get("h", d["_h"])

    def __setattr__(self, key, value):
        if key in _FIELDS:
            if key in ("x", "y", "vx", "vy", "size", "angle"):
                if isinstance(value, bool) or not isinstance(value, (int, float)):
                    raise TypeError(f"{key} phải là một số, không phải {type(value).__name__}")
            self.__dict__[key] = value
            if key == "size":
                self.__dict__["_w"] = 48 * value / 100
                self.__dict__["_h"] = 48 * value / 100
            _ops.append(["set", self._id, key, value])
        else:
            raise AttributeError(f"Nhân vật không có thuộc tính '{key}'")

    def __repr__(self):
        return f"<Nhân vật {self._name} x={self.x:.0f} y={self.y:.0f}>"

    @property
    def name(self):
        return self._name

    def hide(self):
        self.visible = False

    def show(self):
        self.visible = True

    def say(self, text, seconds=2):
        _ops.append(["say", self._id, str(text), seconds])

    def go_random(self):
        self.x = _random.randint(24, STAGE_W - 24)
        self.y = _random.randint(24, STAGE_H - 24)

    def clone(self, x=None, y=None):
        _state["clone_n"] += 1
        nid = f"{self._name}#{_state['clone_n']}"
        if x is None:
            x = _random.randint(24, STAGE_W - 24)
        if y is None:
            y = _random.randint(24, STAGE_H - 24)
        data = {f: self.__dict__[f] for f in _FIELDS}
        data.update({"x": x, "y": y, "visible": True, "w": self._w, "h": self._h})
        sp = Sprite(nid, self._name, data)
        _sprites[nid] = sp
        _ops.append(["clone", self._id, nid, x, y])
        return sp

    def delete(self):
        _ops.append(["delete", self._id])
        self.__dict__["visible"] = False

    def touching(self, other):
        if not self.visible:
            return False
        group = [s for s in _sprites.values() if s._name == other._name and s.visible and s is not self]
        for o in group:
            if abs(self.x - o.x) * 2 < (self._w + o._w) * 0.8 and abs(self.y - o.y) * 2 < (self._h + o._h) * 0.8:
                return True
        return False


# ---------- Đăng ký sự kiện ----------
def on_start(f):
    _handlers["start"].append(f)
    return f


def on_frame(f):
    _handlers["frame"].append(f)
    return f


def on_key(key):
    def deco(f):
        _handlers["key"].append((str(key), f))
        return f
    return deco


def on_click(sprite):
    def deco(f):
        _handlers["click"].append((sprite._name, f))
        return f
    return deco


def on_collide(a, b):
    def deco(f):
        _handlers["collide"].append((a._name, b._name, f))
        return f
    return deco


def every(seconds):
    def deco(f):
        _handlers["every"].append((float(seconds), f))
        return f
    return deco


def after(seconds):
    def deco(f):
        _handlers["after"].append((float(seconds), f))
        return f
    return deco


# ---------- Trò chơi ----------
def add_score(n=1):
    _state["score"] += n
    _ops.append(["score", _state["score"]])


def set_score(n):
    _state["score"] = n
    _ops.append(["score", n])


def get_score():
    return _state["score"]


def lose_life(n=1):
    _state["lives"] -= n
    _ops.append(["lives", _state["lives"]])


def set_lives(n):
    _state["lives"] = n
    _ops.append(["lives", n])


def get_lives():
    return _state["lives"]


def game_over():
    _ops.append(["end", "lose"])


def win():
    _ops.append(["end", "win"])


def play_sound(name="ting"):
    _ops.append(["sound", str(name)])


def key_pressed(key):
    return str(key) in _state["keys"]


def random_x():
    return _random.randint(24, STAGE_W - 24)


def random_y():
    return _random.randint(24, STAGE_H - 24)


# ---------- Dùng nội bộ bởi worker ----------
def _create_sprites(scene):
    for s in scene:
        _sprites[s["id"]] = Sprite(s["id"], s["name"], s)
    return {s["name"]: _sprites[s["id"]] for s in scene if s["id"] == s["name"]}


def _sync(state):
    _state["score"] = state.get("score", _state["score"])
    _state["lives"] = state.get("lives", _state["lives"])
    _state["keys"] = state.get("keys", [])
    seen = set()
    for sid, data in state.get("sprites", {}).items():
        seen.add(sid)
        if sid in _sprites:
            _sprites[sid]._load(data)
        else:
            _sprites[sid] = Sprite(sid, data.get("name", sid), data)
    for sid in list(_sprites):
        if sid not in seen and "#" in sid:
            del _sprites[sid]


def _registry():
    return {
        "start": len(_handlers["start"]),
        "keys": [k for k, _ in _handlers["key"]],
        "clicks": [n for n, _ in _handlers["click"]],
        "collides": [[a, b] for a, b, _ in _handlers["collide"]],
        "frame": len(_handlers["frame"]) > 0,
        "every": [s for s, _ in _handlers["every"]],
        "after": [s for s, _ in _handlers["after"]],
    }


def _call(f, *args):
    n = f.__code__.co_argcount
    f(*args[:n])


def _dispatch(ev):
    t = ev["t"]
    if t == "start":
        for f in _handlers["start"]:
            f()
    elif t == "key":
        for k, f in _handlers["key"]:
            if k == ev["key"]:
                f()
    elif t == "click":
        _, f = _handlers["click"][ev["i"]]
        _call(f, _sprites.get(ev["id"]))
    elif t == "collide":
        _, _, f = _handlers["collide"][ev["i"]]
        a = _sprites.get(ev["a"])
        b = _sprites.get(ev["b"])
        if a is not None and b is not None:
            _call(f, b, a)
    elif t == "every":
        _handlers["every"][ev["i"]][1]()
    elif t == "after":
        _handlers["after"][ev["i"]][1]()
    elif t == "frame":
        for f in _handlers["frame"]:
            f()


def _take_ops():
    global _ops
    o = _ops
    _ops = []
    return o
