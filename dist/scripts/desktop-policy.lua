-- desktop-policy.lua — Keep one log per player and one owner for automatic window pinning
local mp = require("mp")
local msg = require("mp.msg")
local utils = require("mp.utils")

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

local function configure_log()
    if k_option_is_set("log-file") then return end
    local runtime = k_get_xdg_runtime_dir()
    if not runtime then return end
    local name = ("mpv-%d-%d.log"):format(utils.getpid(), os.time())
    local ok, err = mp.set_property("options/log-file", utils.join_path(runtime, name))
    if not ok then
        msg.warn("Could not open the per-player MPV log: " .. tostring(err))
    end
end

local baseline
local applied
local previous_policy

local function reconcile()
    local policy
    if mp.get_property_bool("pause", false) then
        policy = false
    elseif mp.get_property_bool("fullscreen", false) or mp.get_property_bool("window-maximized", false) then
        policy = true
    end

    if policy == previous_policy then
        return
    end
    previous_policy = policy
    local current = mp.get_property_bool("ontop", false)
    if policy == nil then
        if applied ~= nil and current == applied and current ~= baseline then
            mp.set_property_bool("ontop", baseline)
        end
        baseline, applied = nil, nil
        return
    end
    if applied == nil or current ~= applied then
        baseline = current
    end
    local ok, err = mp.set_property_bool("ontop", policy)
    if ok then
        applied = policy
    else
        msg.warn("Could not apply the MPV on-top policy: " .. tostring(err))
    end
end

configure_log()
for _, name in ipairs({ "pause", "fullscreen", "window-maximized" }) do
    mp.observe_property(name, "bool", reconcile)
end
