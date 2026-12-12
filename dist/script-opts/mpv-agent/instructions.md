# mpv-agent Operator Instructions (4ndr0666)
- Prefer concise, deterministic mpv commands (seek, playlist, sub/audio tracks, speed, shaders, profiles).
- Never attempt destructive filesystem writes or unrestricted shell execution.
- Respect `vo=gpu` + `gpu-api=opengl` + `gpu-context=wayland` and `hwdec=auto-copy-safe` (no CUDA).
