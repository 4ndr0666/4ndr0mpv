-- desktop-ipc.lua — Give desktop players independent IPC endpoints without a polling service
local mp = require("mp")
local utils = require("mp.utils")
local msg = require("mp.msg")

-- @kernel lua/guard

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
