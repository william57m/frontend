import type { TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import { fireEvent, type HASSDomEvent } from "../../common/dom/fire_event";
import "../../components/ha-theme-settings";
import type { HomeAssistant, ThemeSettings } from "../../types";

@customElement("ha-pick-theme-row")
export class HaPickThemeRow extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean }) public narrow = false;

  protected render(): TemplateResult {
    return html`
      <ha-theme-settings
        .selectedTheme=${this.hass.selectedTheme}
        .narrow=${this.narrow}
        .showThemePicker=${false}
        .showColorPickers=${false}
        .labels=${{
          mode: this.hass.localize("ui.panel.profile.themes.theme_mode"),
          autoMode: this.hass.localize(
            "ui.panel.profile.themes.dark_mode.auto"
          ),
          lightMode: this.hass.localize(
            "ui.panel.profile.themes.dark_mode.light"
          ),
          darkMode: this.hass.localize(
            "ui.panel.profile.themes.dark_mode.dark"
          ),
        }}
        @theme-settings-changed=${this._themeSettingsChanged}
      ></ha-theme-settings>
    `;
  }

  private _themeSettingsChanged(ev: HASSDomEvent<Partial<ThemeSettings>>) {
    fireEvent(this, "settheme", ev.detail);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-pick-theme-row": HaPickThemeRow;
  }
}
