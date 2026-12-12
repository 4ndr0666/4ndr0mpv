-- desktop-ipc.lua — Give desktop players independent IPC endpoints without a polling service
local mp = require("mp")
local utils = require("mp.utils")
local msg = require("mp.msg")

-- === BEGIN KERNEL: lua/guard ===
-- kernel/lua/guard.lua — Nil-safe mpv property, geometry, hwdec, & XDG runtime guards

local function k_clamp(val, min, max)
    assert(min <= max)
    if val < min then return min end
    if val > max then return max end
    return val
end

local function k_get_mouse()
    local pos = mp.get_property_native("mouse-pos")
    if pos and pos.x and pos.y then
        return pos.x, pos.y
    end
    if mp.get_mouse_pos then
        return mp.get_mouse_pos()
    end
    return 0, 0
end

local function k_get_dims()
    local vid_w = mp.get_property_number("width")
    local vid_h = mp.get_property_number("height")
    local osd_w = mp.get_property_number("osd-width")
    local osd_h = mp.get_property_number("osd-height")
    if not vid_w or not vid_h or not osd_w or not osd_h then return nil end
    if vid_w <= 0 or vid_h <= 0 or osd_w <= 0 or osd_h <= 0 then return nil end
    return vid_w, vid_h, osd_w, osd_h
end

local function k_hwdec_allows_crop(hwdec)
    if not hwdec or hwdec == "" then return false end
    return hwdec == "no" or hwdec == "mediacodec" or hwdec:sub(-5) == "-copy"
end

local function k_option_is_set(opt)
    return mp.get_property_native("option-info/" .. opt .. "/set-from-commandline", false)
        or mp.get_property("options/" .. opt, "") ~= ""
end

local function k_get_xdg_runtime_dir()
    local runtime = os.getenv("XDG_RUNTIME_DIR")
    if not runtime or runtime:sub(1, 1) ~= "/" then
        return nil
    end
    return runtime
end
-- === END KERNEL: lua/guard ===

local option = "input-ipc-server"
if k_option_is_set(option) then return end

local runtime = k_get_xdg_runtime_dir()
if not runtime then
    msg.warn("No absolute XDG_RUNTIME_DIR; automatic MPV IPC is unavailable")
    return
end

local endpoint = utils.join_path(runtime, "mpv-" .. utils.getpid() .. ".sock")
if #endpoint >= 108 then
    msg.warn("MPV IPC socket path exceeds the Linux Unix socket limit")
    return
end
local ok, err = mp.set_property("options/" .. option, endpoint)
if not ok then
    msg.warn("Could not configure the per-player MPV IPC socket: " .. tostring(err))
end
