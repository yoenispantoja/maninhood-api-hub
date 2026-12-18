import { MhHubWidget } from './componentes/mh-hub-widget.js';

// Registro idempotente: el script puede incluirse más de una vez sin error.
if (!customElements.get('mh-hub-widget')) customElements.define('mh-hub-widget', MhHubWidget);
