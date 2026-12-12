-- master_reset.lua — Full playback/EQ/geometry/crop/loop reset
local function master_clean()
    local props = {
        contrast = 0, brightness = 0, gamma = 0, saturation = 0, hue = 0,
        ["video-zoom"] = 0, ["video-pan-x"] = 0, ["video-pan-y"] = 0,
        ["video-rotate"] = 0, panscan = 0, speed = 1.0,
        ["ab-loop-a"] = "no", ["ab-loop-b"] = "no",
    }
    for k, v in pairs(props) do
        mp.set_property(k, v)
    end
    mp.command("no-osd vf del @easycrop:crop")
    mp.osd_message("System Purge: EQ, Geometry, Speed, Crop & Loop Reset", 3)
end

mp.add_key_binding("Alt+0", "master_clean", master_clean)
