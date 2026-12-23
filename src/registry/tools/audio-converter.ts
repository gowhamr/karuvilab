import { ToolEntry } from '../types';

export const audioConverter: ToolEntry = {
  "id": "audio-converter",
  "name": "Audio Converter",
  "desc": "Convert audio files between MP3 and WAV formats directly in your browser using Web Audio decoding and local workers with zero server uploads.",
  "href": "/media-tools/audio-converter/",
  "category": "media",
  "subCategory": "Audio",
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "audio converter",
    "mp3 to wav",
    "wav to mp3",
    "media"
  ],
  "input": "any-file",
  "output": "any-file",
  "related": ["video-trim", "video-metadata-viewer", "gif-creator", "mic-camera-tester"],
  "requiresNetwork": false
};
