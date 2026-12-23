import { ToolEntry } from '../types';

export const videoMetadataViewer: ToolEntry = {
  "id": "video-metadata-viewer",
  "name": "Video Metadata Viewer",
  "desc": "Inspect local video dimensions, duration, file size, container type, and average bitrate directly in your browser without uploading files.",
  "href": "/media-tools/video-metadata-viewer/",
  "category": "media",
  "subCategory": "Video",
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "video metadata viewer",
    "video resolution",
    "bitrate checker",
    "media"
  ],
  "input": "any-file",
  "output": "json",
  "related": ["video-trim", "audio-converter", "gif-creator", "metadata-viewer"],
  "requiresNetwork": false
};
