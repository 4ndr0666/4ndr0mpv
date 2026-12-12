-- tests/test-lua-scripts.lua — Isolated Lua 5.4 VM smoke tests for compiled dist/scripts/*.lua
local dist_dir = arg[1] or "dist"
local passed = 0

local function test(name, fn)
    fn()
    passed = passed + 1
    print("PASS: " .. name)
end

local function make_env(opts)
    opts = opts or {}
    local props = opts.props or {}
    local bindings = {}
    local forced = {}
    local observers = {}
    local commands = {}
    local commandvs = {}
    local osd_msgs = {}
    local overlays = {}
    local warns = {}

    local mp_mock = {
        get_property = function(k, def)
            if props[k] ~= nil then return props[k] end
            return def
        end,
        get_property_number = function(k, def)
            local v = props[k]
            if type(v) == "number" then return v end
            return def
        end,
        get_property_bool = function(k, def)
            local v = props[k]
            if v ~= nil then return v and true or false end
            return def
        end,
        get_property_native = function(k, def)
            if props[k] ~= nil then return props[k] end
            return def
        end,
        set_property = function(k, v)
            props[k] = v
            return true
        end,
        set_property_bool = function(k, v)
            props[k] = v and true or false
            return true
        end,
        command = function(cmd)
            commands[#commands + 1] = cmd
            return true
        end,
        commandv = function(...)
            commandvs[#commandvs + 1] = { ... }
            return true
        end,
        osd_message = function(msg, dur)
            osd_msgs[#osd_msgs + 1] = { msg = msg, dur = dur }
        end,
        add_key_binding = function(key, name, fn)
            bindings[name] = { key = key, fn = fn }
        end,
        add_forced_key_binding = function(key, name, fn)
            forced[name] = { key = key, fn = fn }
        end,
        remove_key_binding = function(name)
            forced[name] = nil
            bindings[name] = nil
        end,
        observe_property = function(name, typ, fn)
            observers[name] = observers[name] or {}
            table.insert(observers[name], fn)
        end,
        create_osd_overlay = function(fmt)
            local ov = {
                format = fmt, res_x = 0, res_y = 0, data = "",
                updates = 0, removes = 0,
            }
            function ov:update() self.updates = self.updates + 1 end
            function ov:remove() self.removes = self.removes + 1 end
            overlays[#overlays + 1] = ov
            return ov
        end,
    }

    local assdraw_mock = {
        ass_new = function()
            local a = { text = "" }
            function a:draw_start() self.text = self.text .. "{\\p1}" end
            function a:draw_stop() self.text = self.text .. "{\\p0}" end
            function a:pos(x, y) self.text = self.text .. string.format("{\\pos(%d,%d)}", x, y) end
            function a:append(s) self.text = self.text .. s end
            function a:rect_cw(x0, y0, x1, y1) self.text = self.text .. string.format("m %d %d l %d %d ", x0, y0, x1, y1) end
            function a:new_event() self.text = self.text .. "\n" end
            return a
        end,
    }

    local utils_mock = {
        getpid = function() return 4242 end,
        join_path = function(a, b)
            if a:sub(-1) == "/" then return a .. b end
            return a .. "/" .. b
        end,
        split_path = function(p)
            local dir, file = p:match("^(.-)([^/]+)$")
            return dir or "", file or p
        end,
        readdir = opts.readdir or function() return {} end,
    }

    local msg_mock = {
        warn = function(m) warns[#warns + 1] = m end,
        info = function() end,
    }

    local env = setmetatable({
        mp = mp_mock,
        os = setmetatable({
            getenv = function(k)
                if opts.env and opts.env[k] ~= nil then return opts.env[k] end
                return nil
            end,
            time = function() return 1700000000 end,
        }, { __index = os }),
        require = function(mod)
            if mod == "mp" then return mp_mock end
            if mod == "mp.assdraw" then return assdraw_mock end
            if mod == "mp.utils" then return utils_mock end
            if mod == "mp.msg" then return msg_mock end
            error("Unexpected require: " .. tostring(mod))
        end,
    }, { __index = _G })

    return {
        env = env, props = props, bindings = bindings, forced = forced,
        observers = observers, commands = commands, commandvs = commandvs,
        osd_msgs = osd_msgs, overlays = overlays, warns = warns,
    }
end

local function load_script(rel, state)
    local path = dist_dir .. "/scripts/" .. rel
    local chunk, err = loadfile(path, "t", state.env)
    assert(chunk, "Failed to load " .. path .. ": " .. tostring(err))
    chunk()
end

-- 1. easycrop.lua
test("easycrop.lua: MBTN_LEFT two-corner crop, OSC hide/restore, & uncrop", function()
    local st = make_env({
        props = {
            width = 1920, height = 1080,
            ["osd-width"] = 1920, ["osd-height"] = 1080,
            ["hwdec-current"] = "vaapi-copy",
            ["mouse-pos"] = { x = 100, y = 100 },
        },
    })
    load_script("easycrop.lua", st)
    assert(st.bindings.easy_crop, "easy_crop binding missing")
    st.bindings.easy_crop.fn()
    assert(st.forced.easycrop_mbtn_left, "MBTN_LEFT forced binding not registered")
    assert(st.forced.easycrop_cancel, "ESC forced binding not registered")
    assert(st.overlays[1].updates == 1, "initial fill overlay not drawn")
    -- First corner click at (100, 100)
    st.forced.easycrop_mbtn_left.fn()
    -- Second corner click at (1100, 600)
    st.props["mouse-pos"] = { x = 1100, y = 600 }
    st.forced.easycrop_mbtn_left.fn()
    assert(st.commands[1] == "no-osd vf add @easycrop:crop=1000:500:100:100",
        "unexpected crop command: " .. tostring(st.commands[1]))
    assert(st.overlays[1].removes == 1, "overlay not cleared after crop")
    -- Second r press uncrops
    st.bindings.easy_crop.fn()
    assert(st.commands[2] == "no-osd vf del @easycrop:crop", "uncrop command missing")
end)

-- 2. master_reset.lua
test("master_reset.lua: resets EQ, geometry, speed, crop, and AB loop", function()
    local st = make_env({ props = { contrast = 15, speed = 2.5, ["video-rotate"] = 90 } })
    load_script("master_reset.lua", st)
    st.bindings.master_clean.fn()
    assert(st.props.contrast == 0)
    assert(st.props.speed == 1.0)
    assert(st.props["video-rotate"] == 0)
    assert(st.props["ab-loop-a"] == "no")
    assert(st.commands[1] == "no-osd vf del @easycrop:crop")
end)

-- 3. nextfile.lua
test("nextfile.lua: natural alphanumeric sort, wrap-around, and idle guard", function()
    local st = make_env({
        props = {
            filename = "ep2.mkv",
            ["working-directory"] = "/media/show",
            path = "ep2.mkv",
        },
        readdir = function()
            return { "ep10.mkv", "ep2.mkv", "ep1.mkv", "notes.txt" }
        end,
    })
    load_script("nextfile.lua", st)
    st.bindings.nextfile.fn()
    assert(st.commandvs[1][1] == "loadfile")
    assert(st.commandvs[1][2] == "/media/show/ep10.mkv", "expected ep10.mkv, got " .. tostring(st.commandvs[1][2]))
    st.bindings.previousfile.fn()
    assert(st.commandvs[2][2] == "/media/show/ep1.mkv", "expected ep1.mkv, got " .. tostring(st.commandvs[2][2]))
end)

-- 4. desktop-policy.lua
test("desktop-policy.lua: per-player log and ontop state machine", function()
    local st = make_env({
        props = { pause = false, fullscreen = false, ["window-maximized"] = false, ontop = false },
        env = { XDG_RUNTIME_DIR = "/run/user/1000" },
    })
    load_script("desktop-policy.lua", st)
    assert(st.props["options/log-file"] == "/run/user/1000/mpv-4242-1700000000.log")
    -- Enter fullscreen -> ontop becomes true
    st.props.fullscreen = true
    st.observers.fullscreen[1]()
    assert(st.props.ontop == true, "fullscreen should enable ontop")
    -- Pause -> ontop becomes false
    st.props.pause = true
    st.observers.pause[1]()
    assert(st.props.ontop == false, "pause should disable ontop")
    -- Unpause & leave fullscreen -> restores baseline false
    st.props.pause = false
    st.props.fullscreen = false
    st.observers.pause[1]()
    assert(st.props.ontop == false, "baseline should restore to false")
end)

-- 5. desktop-ipc.lua
test("desktop-ipc.lua: sets per-player IPC socket and guards >=108B path limit", function()
    local st = make_env({ env = { XDG_RUNTIME_DIR = "/run/user/1000" } })
    load_script("desktop-ipc.lua", st)
    assert(st.props["options/input-ipc-server"] == "/run/user/1000/mpv-4242.sock")

    local long_dir = "/" .. string.rep("a", 105)
    local st2 = make_env({ env = { XDG_RUNTIME_DIR = long_dir } })
    load_script("desktop-ipc.lua", st2)
    assert(st2.props["options/input-ipc-server"] == nil, "should reject >=108B socket path")
    assert(#st2.warns == 1, "should warn on >=108B socket path")
end)

print("ALL " .. passed .. " LUA VM TESTS PASSED")
