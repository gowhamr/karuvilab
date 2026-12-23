import { ToolEntry } from '../types';

export const videoTrim: ToolEntry = {
  "id": "video-trim",
  "name": "Video Trimmer",
  "desc": "Select start and end timestamps to clip and export local videos in your browser with real-time range preview and zero server uploads.",
  "href": "/media-tools/video-trim/",
  "category": "media",
  "subCategory": "Video",
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "video trimmer",
    "trim video",
    "cut clip",
    "media"
  ],
  "input": "any-file",
  "output": "any-file",
  "related": ["video-metadata-viewer", "audio-converter", "gif-creator", "mic-camera-tester"],
  "requiresNetwork": false
};
