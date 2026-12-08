import type { TemplateResult } from "lit";
import { css, LitElement, html } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../common/decorators/consume";
import { transform } from "../common/decorators/transform";
import { uiContext } from "../data/context";
import type { HomeAssistantUI } from "../types";

@customElement("ha-logo-svg")
export class HaLogoSvg extends LitElement {
  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean>({
    transformer: ({ themes }) => themes.darkMode,
  })
  private _darkMode?: boolean;

  protected render(): TemplateResult {
    return html`<picture>
      <source
        srcset="/static/images/homebear-logo-dark.svg"
        media=${
          this._darkMode === undefined
            ? "(prefers-color-scheme: dark)"
            : this._darkMode
              ? "all"
              : "not all"
        }
      />
      <img src="/static/images/homebear-logo-light.svg" alt="" />
    </picture>`;
  }

  static styles = css`
    :host {
      display: var(--ha-icon-display, inline-flex);
      align-items: center;
      justify-content: center;
      position: relative;
      vertical-align: middle;
      fill: currentcolor;
      width: var(--mdc-icon-size, 24px);
      height: var(--mdc-icon-size, 24px);
    }
    picture,
    img {
      width: 100%;
      height: 100%;
      pointer-events: none;
      display: block;
    }
  `;
}
declare global {
  interface HTMLElementTagNameMap {
    "ha-logo-svg": HaLogoSvg;
  }
}
