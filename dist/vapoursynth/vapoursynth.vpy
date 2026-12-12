# vim: set ft=python:
# MVTools motion interpolation filter for mpv (VapourSynth R55+/R65+ compatible)
import vapoursynth

core = vapoursynth.core
ignore_threshold = 140
scene_change_percentage = 15

dst_fps = globals().get("display_fps", 60.0)
if not dst_fps or dst_fps <= 0:
    dst_fps = 60.0

if "video_in" in globals():
    clip = video_in
    src_fps = globals().get("container_fps", 24.0)
    if not src_fps or src_fps <= 0:
        src_fps = 24.0
    clip = core.std.AssumeFPS(clip, fpsnum=int(src_fps * 1e6), fpsden=int(1e6))
else:
    clip = core.ffms2.Source(source=in_filename)
    dst_fps = float(dst_fps)

mpix = clip.width * clip.height / 1_000_000.0
src_fps_actual = clip.fps_num / clip.fps_den if clip.fps_den else 0.0

if not (mpix > 2.5 or src_fps_actual > 59.0):
    anal_params = {"overlap": 0, "search": 3, "truemotion": True}
    block_params = {
        "thscd1": ignore_threshold,
        "thscd2": int(scene_change_percentage * 255 / 100),
        "mode": 3,
    }
    if mpix > 1.5:
        anal_params["search"] = 0
        block_params["mode"] = 0

    dst_fps_num = int(dst_fps * 1e4)
    dst_fps_den = int(1e4)
    sup = core.mv.Super(clip, pel=2)
    bvec = core.mv.Analyse(sup, isb=True, **anal_params)
    fvec = core.mv.Analyse(sup, isb=False, **anal_params)
    clip = core.mv.BlockFPS(clip, sup, bvec, fvec, num=dst_fps_num, den=dst_fps_den, **block_params)

clip.set_output()
