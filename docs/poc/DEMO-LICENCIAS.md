# Versión demo: códigos y límites

La app pide un código de demo antes de entrar. Cada código:

- funciona en **un solo teléfono**, el primero donde se activa;
- incluye **5 equipos terminados** (terminar dos veces el mismo equipo de la misma ronda no cuenta doble);
- **vence 7 días** después de activarse.

Al llegar a 5 equipos, la app deja cerrar la ronda abierta para entregar la hoja VOSOA y luego se bloquea. Al vencer, se bloquea de inmediato. La hoja PDF lleva la marca de agua "DEMO".

El conteo vive en Supabase (proyecto `holcim-vosoa-demo`), no en el teléfono. Por eso borrar los datos de la app o reinstalarla no lo reinicia. Terminar un equipo requiere conexión (datos móviles); sin señal, el avance queda guardado y se puede reintentar.

La lógica está en `supabase/migrations/`. La app solo puede llamar a `demo_activate` y `demo_consume`; las tablas no son accesibles con la llave pública.

## Administrar los códigos

Desde **SQL Editor** en el panel de Supabase, o con `npx supabase db query --remote "<sql>"` desde esta carpeta.

Ver el estado de todos los códigos:

```sql
select c.code, c.label, c.device_id is not null as activado, c.expires_at,
       count(u.id) as usados, c.max_uses, c.revoked
from demo_codes c left join demo_uses u on u.code = c.code
group by c.code order by c.label;
```

Crear un código nuevo (8 caracteres, formato `XXXX-XXXX`):

```sql
insert into demo_codes (code, label) values ('ABCD-2345', 'Usuario 5');
```

Dar más equipos o más días a un código:

```sql
update demo_codes set max_uses = 10 where code = 'ABCD-2345';
update demo_codes set expires_at = expires_at + interval '3 days' where code = 'ABCD-2345';
```

Desactivar un código, o liberarlo para otro teléfono:

```sql
update demo_codes set revoked = true where code = 'ABCD-2345';
update demo_codes set device_id = null, activated_at = null, expires_at = null where code = 'ABCD-2345';
```

Apagar toda la demo a partir de una fecha (o ya):

```sql
update demo_settings set ends_at = now() where id = 1;
```

Las apps se enteran al abrirse con señal o al intentar terminar un equipo.

## Desactivar el modo demo

`src/poc/demoConfig.js` → `enabled: false` y volver a compilar. La app vuelve a entrar directo al login del técnico, sin código ni marca de agua.
