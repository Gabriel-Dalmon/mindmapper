// Pictures stay outside boards: a block only names one, and whoever shows boards keeps them.
/** Where pictures are, seen from a file that names them. */
export const PICTURES = 'pictures';
const DATA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
export const isPictureId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{8,40}$/.test(v);
export const isPicture = (v: unknown): v is string => typeof v === 'string' && v.length < 6e5 && DATA.test(v);
/** As an image, so that whatever shows Markdown shows it too. */
export const writePicture = (id: string) => `![](${PICTURES}/${id}.jpg)`;
export const readPicture = (line: string) => line.match(/^\s+!\[[^\]]*\]\((?:[^()]*\/)?([\w-]+)\.\w+\)\s*$/)?.[1];
