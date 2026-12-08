import { css, unsafeCSS } from "lit";

export const brandFontStyles = css`
  @font-face {
    font-family: "Homebear Sofia Pro";
    font-display: swap;
    src: url(${unsafeCSS(__STATIC_PATH__)}fonts/homebear/SofiaProSoft-Medium.woff2)
      format("woff2");
    font-weight: 500;
    font-style: normal;
  }
`;
