/* Quelle von lib/film.js. Bauen: npm i mp4-muxer@5.2.2 webm-muxer@5.1.4 esbuild, dann
   npx esbuild film-bundle.mjs --bundle --minify --format=iife --outfile=film.js */
import * as M from 'mp4-muxer'; import * as W from 'webm-muxer';
window.FILMLIB = { Mp4: M.Muxer, Mp4T: M.ArrayBufferTarget, Webm: W.Muxer, WebmT: W.ArrayBufferTarget };
