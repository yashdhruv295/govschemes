// Small helpers for the scheme bot that need no Firebase (easy to test with plain Node).

const OFFICIAL = /(^|\.)(gov\.in|nic\.in)$/i;

// myScheme's Terms of Use do not allow bots/scrapers to read its pages, so the bot never opens them
const NO_BOT = /(^|\.)myscheme\.gov\.in$/i;
export function isBotAllowedUrl(url) {
  try {
    return isOfficialUrl(url) && !NO_BOT.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function isOfficialUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? OFFICIAL.test(u.hostname) : false;
  } catch {
    return false;
  }
}

export function decode(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ")
    .trim();
}

export function parseRss(xml) {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  const tag = (block, name) => decode((block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i")) || [])[1]);
  return items.map((it) => ({ title: tag(it, "title"), link: tag(it, "link"), date: tag(it, "pubDate") })).filter((x) => x.title && x.link);
}

export function htmlToText(html) {
  return decode(
    String(html)
      .replace(/<(script|style|noscript|header|footer|nav)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}
