-- Un soci deixa de poder llegir si un altre ha pagat, què havia contestat abans
-- i qui i quan el va fitxar.
--
-- S'aplica quan el client de la 101 ja està desplegat: un d'anterior
-- demana aquestes columnes i rep un 42501 a les pantalles de pagaments, de
-- sol·licituds, de la cua i de «qui hi ha dins».
--
-- El permís és per columna i val també per a la junta i per a la fila pròpia:
-- la junta les té per `admin_attendees`, `admin_checkins` i `checkin_roster`.

revoke select (pagado, prev_estado, checked_in_at, checked_in_by, was_registered)
  on public.attendances from authenticated;
