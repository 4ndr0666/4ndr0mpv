-- kernel/lua/osd.lua — ASS color conversion & mpv 0.42+ OSD overlay helpers

local function k_ass_set_color(idx, color)
    assert(#color == 8 or #color == 6)
    local ass = ""
    if #color == 8 then
        local alpha = 0xff - tonumber(color:sub(7, 8), 16)
        ass = string.format("\\%da&H%X&", idx, alpha)
    end
    local bgr = color:sub(5, 6) .. color:sub(3, 4) .. color:sub(1, 2)
    return "{" .. ass .. string.format("\\%dc&H%s&", idx, bgr) .. "}"
end

local function k_create_overlay_helper()
    local ov = mp.create_osd_overlay("ass-events")
    return {
        draw = function(osd_w, osd_h, text)
            ov.res_x = osd_w
            ov.res_y = osd_h
            ov.data = text
            ov:update()
        end,
        clear = function()
            ov:remove()
        end,
    }
end
