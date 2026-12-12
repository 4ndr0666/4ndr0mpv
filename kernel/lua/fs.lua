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
