import { Component, input } from '@angular/core';

/**
 * Viñetas de los cuatro pasos de «Cómo funciona». Dibujadas con los tokens del tema, así
 * funcionan en claro y oscuro. Decorativas: el texto del paso ya lo explica.
 */
@Component({
  selector: 'mh-ilustracion-paso',
  host: { class: 'block', 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 260 160" class="h-auto w-full" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <rect x="1" y="1" width="258" height="158" rx="14" class="fill-mh-surface stroke-mh-border-subtle" />
      @switch (paso()) {
        @case (1) {
          <!-- Ventana de registro de aplicación -->
          <rect x="22" y="22" width="216" height="116" rx="10" class="fill-mh-surface-muted stroke-mh-border" />
          <path d="M22 44h216" class="stroke-mh-border" />
          <circle cx="36" cy="33" r="3" class="fill-mh-border" /><circle cx="47" cy="33" r="3" class="fill-mh-border" /><circle cx="58" cy="33" r="3" class="fill-mh-primary" />
          <rect x="38" y="56" width="90" height="8" rx="4" class="fill-mh-text-muted" fill-opacity="0.35" />
          <rect x="38" y="70" width="184" height="18" rx="6" class="fill-mh-surface stroke-mh-border" />
          <text x="46" y="82.5" class="fill-mh-text-muted" font-size="9" style="font-family: var(--mh-font-body)">Nombre de la aplicación</text>
          <rect x="38" y="94" width="184" height="18" rx="6" class="fill-mh-surface stroke-mh-border" />
          <rect x="46" y="99" width="62" height="8" rx="4" class="fill-mh-primary" fill-opacity="0.2" />
          <text x="52" y="105.5" class="fill-mh-primary" font-size="7.5" style="font-family: var(--mh-font-mono)">tu-dominio</text>
          <rect x="150" y="118" width="72" height="14" rx="7" class="fill-mh-primary" />
          <text x="186" y="128" text-anchor="middle" class="fill-mh-primary-foreground" font-size="8" font-weight="600" style="font-family: var(--mh-font-body)">Registrar</text>
        }
        @case (2) {
          <!-- Dos claves: privada y pública -->
          <g>
            <rect x="24" y="24" width="212" height="50" rx="10" class="fill-mh-surface-muted stroke-mh-border" />
            <circle cx="48" cy="49" r="12" class="fill-mh-primary" fill-opacity="0.15" />
            <path d="M43 52v-3a5 5 0 0 1 10 0v3M42 52h12v8H42z" class="stroke-mh-primary" stroke-width="1.6" />
            <text x="70" y="45" class="fill-mh-text" font-size="9.5" font-weight="600" style="font-family: var(--mh-font-body)">Clave privada · servidor</text>
            <text x="70" y="60" class="fill-mh-text-muted" font-size="9" style="font-family: var(--mh-font-mono)">mhhub_live_••••••</text>
          </g>
          <g>
            <rect x="24" y="86" width="212" height="50" rx="10" class="fill-mh-surface-muted stroke-mh-border" />
            <circle cx="48" cy="111" r="12" class="fill-mh-primary" fill-opacity="0.15" />
            <path d="M42 111a6 6 0 0 1 12 0 6 6 0 0 1-12 0Zm12 0h8m-3 0v4" class="stroke-mh-primary" stroke-width="1.6" />
            <text x="70" y="107" class="fill-mh-text" font-size="9.5" font-weight="600" style="font-family: var(--mh-font-body)">Clave pública · tus dominios</text>
            <text x="70" y="122" class="fill-mh-text-muted" font-size="9" style="font-family: var(--mh-font-mono)">mhhub_pub_••••••</text>
          </g>
        }
        @case (3) {
          <!-- Petición y respuesta -->
          <rect x="22" y="22" width="216" height="116" rx="10" class="fill-mh-code-background" />
          <text x="36" y="46" class="fill-mh-code-accent" font-size="9.5" style="font-family: var(--mh-font-mono)">GET /v1/hora?zonas=…</text>
          <text x="36" y="62" class="fill-mh-code-muted" font-size="8.5" style="font-family: var(--mh-font-mono)">X-API-Key: mhhub_pub_…</text>
          <path d="M36 74h188" stroke="#5EEAD4" stroke-opacity="0.2" />
          <rect x="36" y="84" width="38" height="14" rx="7" fill="#5EEAD4" fill-opacity="0.18" />
          <text x="55" y="94" text-anchor="middle" fill="#5EEAD4" font-size="8" font-weight="600" style="font-family: var(--mh-font-mono)">200 OK</text>
          <text x="36" y="114" class="fill-mh-code-text" font-size="8.5" style="font-family: var(--mh-font-mono)">{{ '{' }} "exito": true,</text>
          <text x="36" y="127" class="fill-mh-code-text" font-size="8.5" style="font-family: var(--mh-font-mono)">  "datos": [ … ] {{ '}' }}</text>
        }
        @case (4) {
          <!-- Widget incrustado -->
          <rect x="22" y="20" width="216" height="24" rx="8" class="fill-mh-code-background" />
          <text x="34" y="35" class="fill-mh-code-accent" font-size="9" style="font-family: var(--mh-font-mono)">&lt;mh-hub-widget tipo="hora"&gt;</text>
          <rect x="22" y="54" width="216" height="86" rx="12" class="fill-mh-surface stroke-mh-primary" stroke-width="1.5" />
          <text x="38" y="74" class="fill-mh-primary" font-size="7.5" font-weight="700" letter-spacing="1.2" style="font-family: var(--mh-font-mono)">HORA MUNDIAL</text>
          <text x="38" y="98" class="fill-mh-text" font-size="14" font-weight="700" style="font-family: var(--mh-font-display)">America/Havana</text>
          <text x="222" y="98" text-anchor="end" class="fill-mh-primary" font-size="17" font-weight="700" style="font-family: var(--mh-font-mono)">16:57</text>
          <path d="M38 108h184" class="stroke-mh-border-subtle" />
          <text x="38" y="125" class="fill-mh-text-muted" font-size="8" style="font-family: var(--mh-font-body)">Fuente: ManinHood (cálculo local)</text>
        }
      }
    </svg>
  `,
})
export class IlustracionPaso {
  readonly paso = input.required<1 | 2 | 3 | 4>();
}
