# Diseño: acceso de cuentas (registro clásico + redes sociales)

**Decisión de Yoenis (18/12/2026):** inicio de sesión con redes sociales o autenticación
clásica con registro. Estado: **diseño, sin implementar**. Cumple 06-SEGURIDAD: nada de
autenticación casera, cookies HTTP-only/Secure, CSRF, Turnstile y límite de intentos.

## Elección

| Pieza | Elección | Motivo |
|---|---|---|
| Biblioteca | Better Auth (código abierto, MIT) en un Worker propio `aplicaciones/cuentas` | Revisada y mantenida; admite D1, correo+contraseña y OAuth sin proveedor de pago |
| Almacén | D1 de registro (tablas `usuario`, `sesion`, `cuenta`, `verificacion` en una migración aditiva) | Sin servicio nuevo; enlaza con `aplicaciones` por `usuario_id` |
| Contraseñas | PBKDF2-SHA-256 nativo de WebCrypto (100 000 iteraciones, máximo de Workers), sal aleatoria de 16 bytes | El scrypt por defecto de Better Auth en JS supera el límite de CPU del plan Free (10 ms) |
| Redes sociales | Google y GitHub (OAuth gratis). Facebook/Apple más adelante si se piden (Apple exige cuenta de pago) | Coste 0 € |
| Sesión | Cookie `__Host-` HTTP-only, Secure, SameSite=Lax, 7 días con renovación; caché de sesión en cookie firmada para no leer D1 en cada vista | Menos lecturas D1 |
| CSRF | Comprobación de `Origin` en toda petición mutante + SameSite | Better Auth lo hace; se prueba |
| Anti-abuso | Turnstile (gratis) en registro, login y recuperación, verificado en servidor; límite de intentos por IP y por correo en el DO de cuotas | 06-SEGURIDAD |
| Correo | Verificación de correo y recuperación de contraseña exigen correo transaccional. **Pendiente de elegir** un proveedor con plan gratuito (requiere alta de cuenta, que decide Yoenis) | Sin correo, el registro clásico no puede abrirse al público |

## Reglas

- La API pública sigue usando solo `X-API-Key`; la cookie de sesión nunca sirve para `/v1/*`.
- Administrador = rol en D1 asignado a mano; nunca se obtiene registrándose.
- Alta pública cerrada mientras la beta sea por invitación: el registro crea la cuenta en
  estado `pendiente` hasta que un administrador la aprueba.
- El panel muestra el secreto de una clave una sola vez y guarda solo el HMAC (ya implementado).
- Secretos OAuth y de sesión como secretos de Wrangler, nunca en el repositorio.

## Pendiente de Yoenis

1. Crear las apps OAuth de Google y GitHub (o autorizarme a hacerlo) con la URL de
   retorno del entorno de staging.
2. Elegir proveedor de correo transaccional gratuito o aceptar registro solo por redes
   sociales al principio.
