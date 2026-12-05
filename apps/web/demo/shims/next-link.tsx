import * as React from "react";
import { navigate } from "./router";

type Props = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; prefetch?: boolean; replace?: boolean; scroll?: boolean };

const Link = React.forwardRef<HTMLAnchorElement, Props>(({ href, prefetch: _p, replace, scroll: _s, onClick, ...rest }, ref) => (
  <a
    ref={ref}
    href={`#${href}`}
    onClick={(e) => {
      onClick?.(e);
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.button !== 0) return;
      e.preventDefault();
      navigate(href, replace);
    }}
    {...rest}
  />
));
Link.displayName = "Link";
export default Link;
