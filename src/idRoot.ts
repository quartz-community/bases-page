import { options } from "preact";
import type { ComponentChildren } from "preact";

/** Starts the ids `useId` generates under it with `prefix`. */
export const IdRoot = (props: { prefix: string; children?: ComponentChildren }) => props.children;

type Mask = [string, number];
// Only exists until Preact 11 upgrade happens with this fix: preactjs/preact#5432
type RenderHook = (vnode: {
  type: unknown;
  props: { prefix: string };
  // the vnode's mask
  __m?: Mask;
  // the component mask, to help with a preact 11 regression
  __c: { __m?: Mask };
}) => void;

// https://github.com/preactjs/preact/pull/5432#issuecomment-7657333130
// fixes duplicate root id's used because preact hydrates per-root, and not
// per-page
const hooks = options as unknown as { __r?: RenderHook };
const previousRender = hooks.__r;
hooks.__r = (vnode) => {
  if (vnode.type === IdRoot) vnode.__m = vnode.__c.__m ||= [vnode.props.prefix, 0];
  previousRender?.(vnode);
};
