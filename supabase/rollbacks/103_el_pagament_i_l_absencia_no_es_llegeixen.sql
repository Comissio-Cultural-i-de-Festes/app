-- Rollback de la migració 103. No és a `migrations/` a posta: un fitxer aquí
-- dins el desfaria el mateix `db push` que acaba d'aplicar-lo.
--
-- Es pot aplicar en qualsevol moment, i és el primer que cal fer si algun client
-- vell es queda sense la pantalla de pagaments.

grant select (pagado, prev_estado, checked_in_at, checked_in_by, was_registered)
  on public.attendances to authenticated;
