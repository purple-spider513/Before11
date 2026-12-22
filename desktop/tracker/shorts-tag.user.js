// ==UserScript==
// @name        Before11: tag YouTube Shorts
// @description Puts [Shorts] in the tab title on Shorts, so Before11's tracker can tell them from videos.
// @version     1.0
// @match       https://www.youtube.com/*
// @grant       none
// ==/UserScript==

const TAG = '[Shorts] '

setInterval(() => {
  const short = location.pathname.startsWith('/shorts/')
  if (short !== document.title.startsWith(TAG)) {
    document.title = short ? TAG + document.title : document.title.slice(TAG.length)
  }
}, 1000)
