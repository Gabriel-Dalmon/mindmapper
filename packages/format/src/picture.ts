// Pictures stay outside boards: a block only names one, and whoever shows boards keeps them.
/** Where pictures are, seen from a file that names them. */
export const PICTURES = 'pictures';
const DATA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
export const isPictureId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{8,40}$/.test(v);
export const isPicture = (v: unknown): v is string => typeof v === 'string' && v.length < 6e5 && DATA.test(v);
/** As an image, so that whatever shows Markdown shows it too. */
export const writePicture = (id: string) => `![](${PICTURES}/${id}.jpg)`;
export const readPicture = (line: string) =>
  line.match(/^\s*!\[[^\]]*\]\((?:\.\/)?pictures\/([a-z0-9]{8,40})\.(?:jpe?g|png|webp)\)\s*$/)?.[1];
/** The file that such a line names when it is any other image, as someone may have written it by hand. */
export function imageNamed(line: string) {
  if (readPicture(line)) return;
  const [, link, wiki] = line.match(/^\s*(?:!\[[^\]]*\]\((.+)\)|!\[\[([^\]|]+)(?:\|[^\]]*)?\]\])\s*$/) ?? [];
  if (wiki) return wiki.trim();
  try {
    return link && decodeURIComponent(link.replace(/^<(.*)>$/, '$1'));
  } catch {
    return link;
  }
}
/** Whether whoever wrote a text knew of pictures. If not, it says nothing by naming none. */
export const knowsPictures = (text: string) => text.trimStart().startsWith('{') || text.includes('![]()');
