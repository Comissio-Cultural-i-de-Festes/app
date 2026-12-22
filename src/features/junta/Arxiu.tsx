import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { AnteriorsBlock } from './AnteriorsBlock'
import { AvisosEstatsBlock } from './AvisosEstatsBlock'
import { AvisosPendentsBlock } from './AvisosPendentsBlock'
import { AvisosProposatsBlock } from './AvisosProposatsBlock'
import { Heading } from './Heading'
import { avisosKeys, fetchProposats } from './avisosApi'
import { fetchPendentsEsperen, pendentsKeys } from './pendentsApi'

/**
 * La part de baix del rebedor: els avisos i les activitats que ja han passat.
 *
 * En un fitxer a part perquè el rebedor és a la instal·lació de TOTHOM: és el camí
 * cap a la porta, que ha de funcionar sense xarxa. Això d'aquí no hi funciona de cap
 * manera, i un soci que no serà mai de la junta no té per què baixar-ho.
 */
export function Arxiu() {
  const { t } = useTranslation()
  const esperen = useQuery({ queryKey: pendentsKeys.esperen(), queryFn: fetchPendentsEsperen })
  const proposats = useQuery({ queryKey: avisosKeys.proposats(), queryFn: fetchProposats })

  // Les files de «Hi ha feina» porten aquí. Ho fa aquest bloc i no el rebedor perquè
  // és qui sap quan hi és.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash === '#avisos-pendents' || hash === '#avisos-proposats') {
      document.getElementById(hash.slice(1))?.scrollIntoView()
    }
  }, [hash])

  return (
    <>
      {/* ── Els avisos per validar ──
          Abans que els escalons: un proposat encara no hi compta, i el que el
          fa comptar és que algú d'aquí el validi. */}
      <span id="avisos-proposats" />
      <Heading
        title={t('junta.proposats.title')}
        sub={t('junta.proposats.lede')}
        aside={
          proposats.data === undefined
            ? undefined
            : t('junta.proposats.count', { count: proposats.data.length })
        }
      />
      <AvisosProposatsBlock />

      {/* ── Els avisos del curs ──
          Quanta gent hi ha a cada escaló. Viu fora de «Hi ha feina» a posta:
          «ok» no és feina, i els quatre números es llegeixen junts o no es
          llegeixen. */}
      <Heading title={t('junta.home.estats.title')} sub={t('junta.home.estats.sub')} />
      <AvisosEstatsBlock />

      {/* ── Els avisos pendents ──
          Per a gent sense compte. El número de la dreta és quants esperen;
          els que demanen una decisió també surten a «Hi ha feina». */}
      <span id="avisos-pendents" />
      <Heading
        title={t('junta.pendents.title')}
        sub={t('junta.pendents.lede')}
        aside={
          esperen.data === undefined
            ? undefined
            : t('junta.pendents.count', { count: esperen.data.length })
        }
      />
      <AvisosPendentsBlock />

      {/* ── Les que ja s'han acabat ──
          Just sota les que venen: és la mateixa llista, cap enrere. */}
      <AnteriorsBlock />
    </>
  )
}
