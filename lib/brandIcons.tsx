import type { Metadata } from 'next';
import { ImageResponse } from 'next/og';
import { BRAND } from '@/config/brand';

/**
 * Tab and mobile icons generated from the logo in config/brand.ts: changing the logo changes
 * them. Served by app/favicon.svg, app/favicon.ico and app/apple-touch-icon.png (route handlers
 * with an extension in the path, same layout as the admin panel).
 */

const ICO_SIZE = 32;
const APPLE_SIZE = 180;
/** iOS paints transparent areas black: the icon goes on white with some padding. */
const APPLE_PADDING = 22;
const APPLE_BACKGROUND = '#FFFFFF';
const ICO_HEADER_BYTES = 22;

/** The mark as a complete SVG file. */
export const brandMarkSvg = (): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND.mark.viewBox}">${BRAND.mark.svg}</svg>`;

/**
 * Changes when the logo changes. Used as `?v=` on the icon links: browsers cache the favicon for a
 * long time and would keep showing the previous one otherwise.
 */
export const brandIconVersion = (): string => {
  const svg = brandMarkSvg();
  let hash = 5381;
  for (let i = 0; i < svg.length; i++) hash = ((hash << 5) + hash + svg.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
};

/** Icon links for the root layout `metadata`. */
export const brandIconsMetadata = (): Metadata['icons'] => {
  const version = `?v=${brandIconVersion()}`;
  return {
    icon: [
      { url: `/favicon.ico${version}`, sizes: `${ICO_SIZE}x${ICO_SIZE}` },
      { url: `/favicon.svg${version}`, type: 'image/svg+xml' },
    ],
    apple: `/apple-touch-icon.png${version}`,
  };
};

/** A PNG inside a single-image .ico: browsers accept PNG payloads in .ico files. */
export const pngToIco = (png: ArrayBuffer, size: number): Uint8Array => {
  const ico = new Uint8Array(ICO_HEADER_BYTES + png.byteLength);
  const view = new DataView(ico.buffer);
  view.setUint16(2, 1, true); // type: icon
  view.setUint16(4, 1, true); // image count
  view.setUint8(6, size % 256); // width and height: 0 means 256
  view.setUint8(7, size % 256);
  view.setUint16(10, 1, true); // color planes
  view.setUint16(12, 32, true); // bits per pixel
  view.setUint32(14, png.byteLength, true);
  view.setUint32(18, ICO_HEADER_BYTES, true); // image offset
  ico.set(new Uint8Array(png), ICO_HEADER_BYTES);
  return ico;
};

/** The mark as a square PNG of `size` px, with `padding` around it over `background`. */
const brandMarkPng = (size: number, padding = 0, background = 'transparent'): ImageResponse => {
  const src = `data:image/svg+xml;base64,${Buffer.from(brandMarkSvg()).toString('base64')}`;
  const inner = size - padding * 2;
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={inner} height={inner} alt="" />
      </div>
    ),
    { width: size, height: size },
  );
};

export const faviconSvgResponse = (): Response =>
  new Response(brandMarkSvg(), { headers: { 'Content-Type': 'image/svg+xml' } });

export const faviconIcoResponse = async (): Promise<Response> => {
  const png = await brandMarkPng(ICO_SIZE).arrayBuffer();
  return new Response(pngToIco(png, ICO_SIZE), { headers: { 'Content-Type': 'image/x-icon' } });
};

export const appleTouchIconResponse = (): Response =>
  brandMarkPng(APPLE_SIZE, APPLE_PADDING, APPLE_BACKGROUND);
