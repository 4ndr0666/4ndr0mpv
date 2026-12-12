-- easycrop.lua — Interactive video cropper (mpv 0.42+ / Wayland / ModernZ compatible)
local assdraw = require("mp.assdraw")

-- @kernel lua/guard
-- @kernel lua/osd

local script_name = "easycrop"
local overlay = k_create_overlay_helper()
local points = {}
local cropping = false

local function swizzle_points(p1, p2)
    if p1.x > p2.x then p1.x, p2.x = p2.x, p1.x end
    if p1.y > p2.y then p1.y, p2.y = p2.y, p1.y end
end

local function video_space_from_screen_space(ssp)
    local vid_w, vid_h, osd_w, osd_h = k_get_dims()
    if not vid_w then return nil end
    local scale = math.min(osd_w / vid_w, osd_h / vid_h)
    local vid_sw, vid_sh = scale * vid_w, scale * vid_h
    local off_x = math.floor((osd_w - vid_sw) / 2)
    local off_y = math.floor((osd_h - vid_sh) / 2)
    return {
        x = math.floor((k_clamp(ssp.x, off_x, off_x + vid_sw) - off_x) / scale),
        y = math.floor((k_clamp(ssp.y, off_y, off_y + vid_sh) - off_y) / scale),
    }
end

local function screen_space_from_video_space(vsp)
    local vid_w, vid_h, osd_w, osd_h = k_get_dims()
    if not vid_w then return nil end
    local scale = math.min(osd_w / vid_w, osd_h / vid_h)
    local off_x = math.floor((osd_w - scale * vid_w) / 2)
    local off_y = math.floor((osd_h - scale * vid_h) / 2)
    return { x = vsp.x * scale + off_x, y = vsp.y * scale + off_y }
end

local function draw_rect(p1, p2)
    local osd_w = mp.get_property_number("osd-width")
    local osd_h = mp.get_property_number("osd-height")
    if not osd_w or not osd_h then return end

    local ass = assdraw.ass_new()
    ass:draw_start()
    ass:pos(0, 0)
    ass:append(k_ass_set_color(1, "000000aa"))
    ass:append(k_ass_set_color(3, "00000000"))

    local l, r = math.min(p1.x, p2.x), math.max(p1.x, p2.x)
    local u, d = math.min(p1.y, p2.y), math.max(p1.y, p2.y)
    ass:rect_cw(0, 0, l, osd_h)
    ass:rect_cw(r, 0, osd_w, osd_h)
    ass:rect_cw(l, 0, r, u)
    ass:rect_cw(l, d, r, osd_h)
    ass:draw_stop()

    ass:new_event()
    ass:draw_start()
    ass:pos(0, 0)
    ass:append(k_ass_set_color(1, "00000000"))
    ass:append(k_ass_set_color(3, "ffffffdd"))
    ass:append("{\\bord2}")
    ass:rect_cw(l, u, r, d)
    ass:draw_stop()

    overlay.draw(osd_w, osd_h, ass.text)
end

local function draw_fill()
    local osd_w = mp.get_property_number("osd-width")
    local osd_h = mp.get_property_number("osd-height")
    if not osd_w or not osd_h then return end

    local ass = assdraw.ass_new()
    ass:draw_start()
    ass:pos(0, 0)
    ass:append(k_ass_set_color(1, "000000aa"))
    ass:append(k_ass_set_color(3, "00000000"))
    ass:rect_cw(0, 0, osd_w, osd_h)
    ass:draw_stop()
    overlay.draw(osd_w, osd_h, ass.text)
end

local function draw_cropper()
    if cropping and #points == 1 then
        local p1 = screen_space_from_video_space(points[1])
        if not p1 then return end
        local mx, my = k_get_mouse()
        draw_rect(p1, { x = mx, y = my })
    end
end

local function uncrop()
    mp.command("no-osd vf del @" .. script_name .. ":crop")
end

local function crop(p1, p2)
    swizzle_points(p1, p2)
    local w, h = p2.x - p1.x, p2.y - p1.y
    if w <= 0 or h <= 0 then
        mp.osd_message("Crop aborted: zero-area selection", 2)
        points = {}
        return
    end
    local ok = mp.command(string.format(
        "no-osd vf add @%s:crop=%d:%d:%d:%d", script_name, w, h, p1.x, p1.y))
    if not ok then
        mp.osd_message("Cropping failed", 2)
        points = {}
    end
end

local function easycrop_stop(clear_points)
    cropping = false
    if clear_points then points = {} end
    mp.remove_key_binding("easycrop_mbtn_left")
    mp.remove_key_binding("easycrop_cancel")
    mp.commandv("script-message", "osc-visibility", "auto", "no-osd")
    overlay.clear()
end

local function mouse_btn0_cb()
    if not cropping then return end
    local mx, my = k_get_mouse()
    local pt = video_space_from_screen_space({ x = mx, y = my })
    if not pt then
        easycrop_stop(true)
        return
    end
    table.insert(points, pt)
    if #points == 1 then
        draw_cropper()
    elseif #points == 2 then
        crop(points[1], points[2])
        easycrop_stop(false)
    end
end

local function easycrop_start()
    if not k_get_dims() then
        return mp.osd_message("easycrop: no active video", 2)
    end
    local hwdec = mp.get_property("hwdec-current")
    if not k_hwdec_allows_crop(hwdec) then
        return mp.osd_message("Cropping requires swdec or *-copy hwdec (current: " .. tostring(hwdec) .. ")", 3)
    end

    if #points ~= 0 then
        uncrop()
        points = {}
        return
    end

    mp.commandv("script-message", "osc-visibility", "never", "no-osd")
    cropping = true
    mp.add_forced_key_binding("MBTN_LEFT", "easycrop_mbtn_left", mouse_btn0_cb)
    mp.add_forced_key_binding("ESC", "easycrop_cancel", function() easycrop_stop(true) end)
    draw_fill()
end

local function easycrop_activate()
    if cropping then
        easycrop_stop(true)
    else
        easycrop_start()
    end
end

mp.observe_property("mouse-pos", "native", draw_cropper)
mp.observe_property("osd-width", "native", draw_cropper)
mp.observe_property("osd-height", "native", draw_cropper)
mp.add_key_binding("r", "easy_crop", easycrop_activate)
