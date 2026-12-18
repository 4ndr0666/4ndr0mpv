-- svp-cast.lua — Non-blocking SVPlayer TV cast bridge for 4ndr0MPV
-- Preserves hwdec=vaapi-copy and input-ipc-server=/tmp/mpvsocket; delegates to svp-cli.

local mp = require("mp")

local function resolve_svp_cli()
    local env_bin = os.getenv("SVP_CLI_BIN")
    if env_bin and env_bin ~= "" then
        return env_bin
    end
    local home = os.getenv("HOME") or ""
    local candidates = {
        home .. "/.local/bin/svp-cli",
        "/home/git/clone/4ndr0666/scr/install/svp/tools/svp-cli",
        "svp-cli",
    }
    for _, cand in ipairs(candidates) do
        if cand == "svp-cli" then
            return cand
        end
        local fh = io.open(cand, "r")
        if fh then
            fh:close()
            return cand
        end
    end
    return "svp-cli"
end

local function dispatch(subcmd, label)
    local bin = resolve_svp_cli()
    mp.osd_message("[SVP] " .. label .. "...", 2.5)
    mp.command_native_async({
        name = "subprocess",
        playback_only = false,
        capture_stdout = true,
        capture_stderr = true,
        args = { bin, subcmd },
    }, function(success, result, err)
        if success and result and result.status == 0 then
            mp.osd_message("[SVP] Dispatched (" .. label .. ")", 3)
        else
            local detail = err or (result and (result.stderr or result.stdout)) or "unknown error"
            detail = tostring(detail):gsub("[%r%n]+", " "):sub(1, 120)
            mp.osd_message("[SVP] Cast failed: " .. detail, 5)
        end
    end)
end

mp.add_key_binding(nil, "cast", function()
    dispatch("cast-mpv", "active mpv -> AppleTV5,3")
end)

mp.add_key_binding(nil, "cast-clip", function()
    dispatch("cast-clip", "clipboard -> AppleTV5,3")
end)
