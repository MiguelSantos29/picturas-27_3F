#!/bin/sh
# Works as ffmpeg and then cuts the video it wrote. Only for broken-output.yaml.
/usr/bin/ffmpeg "$@" || exit $?
for output; do :; done
case "$output" in
  *.mp4 | *.mp4.part)
    /usr/bin/ffmpeg -v error -y -i "$output" -t 0.5 -c copy "$output.cut.mp4" && mv "$output.cut.mp4" "$output" ;;
esac
