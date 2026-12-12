-- nextfile.lua — Suckless zero-subprocess natural-sorted directory stepper
local utils = require("mp.utils")

-- === BEGIN KERNEL: lua/fs ===
-- kernel/lua/fs.lua — Zero-subprocess natural alphanumeric sort & media directory listing

local function k_alphanum_key(s)
    return s:lower():gsub("%d+", function(n)
        return string.format("%020d", tonumber(n) or 0)
    end)
end

local function k_build_ext_lookup(exts)
    local lookup = {}
    for _, ext in ipairs(exts) do
        lookup[ext:lower()] = true
    end
    return lookup
end

local function k_list_media_files(utils_mod, dir, ext_lookup)
    local entries = utils_mod.readdir(dir, "files")
    if not entries then return nil end
    local files = {}
    for _, name in ipairs(entries) do
        local ext = name:match("^.+%.([^.]+)$")
        if ext and ext_lookup[ext:lower()] then
            files[#files + 1] = name
        end
    end
    table.sort(files, function(a, b)
        local ka, kb = k_alphanum_key(a), k_alphanum_key(b)
        if ka == kb then return a < b end
        return ka < kb
    end)
    return files
end
-- === END KERNEL: lua/fs ===

local settings = {
    filetypes = {
        "jpg", "jpeg", "png", "tif", "tiff", "gif", "webp", "svg", "bmp", "avif", "heic", "jxl",
        "mp3", "wav", "ogm", "flac", "m4a", "wma", "ogg", "opus", "aac", "alac",
        "mkv", "avi", "mp4", "ogv", "webm", "rmvb", "flv", "wmv", "mpeg", "mpg", "m4v", "3gp", "mov", "ts", "m2ts",
    },
    allow_looping = true,
}

local filetype_lookup = k_build_ext_lookup(settings.filetypes)

local function movetofile(forward)
    local filename = mp.get_property("filename")
    if not filename or filename:match("^%a%a+://") then return end
    local pwd = mp.get_property("working-directory")
    local relpath = mp.get_property("path")
    if not pwd or not relpath then return end

    local dir = utils.split_path(utils.join_path(pwd, relpath))
    local files = k_list_media_files(utils, dir, filetype_lookup)
    if not files or #files == 0 then return end

    local idx = nil
    for i, f in ipairs(files) do
        if f == filename then idx = i; break end
    end
    if not idx then return end

    local target_idx = forward and (idx + 1) or (idx - 1)
    if target_idx > #files then
        if not settings.allow_looping then return end
        target_idx = 1
    elseif target_idx < 1 then
        if not settings.allow_looping then return end
        target_idx = #files
    end

    local target = files[target_idx]
    if target == filename then return end
    mp.commandv("loadfile", utils.join_path(dir, target), "replace")
    mp.osd_message("Now playing: " .. target, 3)
end

mp.add_key_binding("Shift+RIGHT", "nextfile", function() movetofile(true) end)
mp.add_key_binding("Shift+LEFT", "previousfile", function() movetofile(false) end)
