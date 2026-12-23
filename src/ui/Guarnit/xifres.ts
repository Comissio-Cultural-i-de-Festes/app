/**
 * On va cada gomet dins de cada xifra de Barlow Condensed, en l'ordre en què s'enganxen:
 * cada punt cau al buit més gran que deixen els d'abans. Dos caràcters per punt, x i y.
 */
const LLETRES =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+,-./:;<=>?@[]^_{|}~'

/** Per a una lletra d'1 px de cos: amplada, àrea de tinta i alçada de les xifres. */
export const AMPLE = [0.453, 0.284, 0.438, 0.436, 0.484, 0.439, 0.44, 0.407, 0.44, 0.435]
export const AREA = [0.202, 0.11, 0.171, 0.169, 0.16, 0.187, 0.203, 0.138, 0.201, 0.203]
export const ALT = 0.7

// prettier-ignore
const PUNTS = [
  'lda:J7BrqAGUvzH*vPa6vmAI9el*msKkwamJKynVJMJcO:Azk!vHk5T*S3hCMEmk9Qtg9ld*ED9XJrvtM%t&nPj/T9DvIHB&qwwUGhCbqaDMrpG$pFO,GoJQh&sLU/e3GYO9lwM4X2jFf8q,BTZ,rkJ.o7Ekphq#sWg,lYV6mAEQuDIBChqSmoE9Fy9uIupdEJudAFvwDen&e:9owMR6KWwplSrsb9R.m-Fs9LnMJ&rIpzvjDXJoM7Kfpmu$IErOP)L#L*mDC$JTFGk8R;GOc-KJh*g6X9p)F(oXlhvSV-sF',
  'LdO:V5NMPu8&VVVkV%LCJ$VDC.LVLlL5UdVJJ,V-UPUqO)PGRYP!LqQ9VxPhD*OR6,QnLxV9U*Q5G/QUUtLZVZL9LhPcQ,LJUGRKRDVhLuH)U!PqRfS:L/LPVSL)UMROSxLGQ%No9*F,RRLSN7TBM,TbM!OxQkT7OCNfS&A-UnOWD&OENjOJ6)OsM&O3TWOORsG%V:R3NTTITiA(LMT-PaNITES$VbQ*O.Q7LfN*RzUvI.C-V+NAT9LXOlF*TUV(E.SoLnSMMbSdMKO$ShUsNvOdJ*SGSlJ&QIOzUyTZNYRB',
  'ZdV:n4B8tv9xQNW6n+oiF+FIcThrc)NAk!v9JvjaP)UXJ3f9djg/ros$M.F#PHAEWPQSd3u4IEmvdYJMgeo99%jmV+h&Q3TAmdD3DuH9J&b:a9nrjhR-KIh+WTK!qyi4r)N7NPa-ebk.m&XaNEk8VMrlr7E(K+G6trFyfmjxCBYWnnP:qta6SJbg8uo#uyB!RDR7OK94O+FFfVFCY3H-SPf6k)d-myjtT39BJ7hoS*w7mgW9r4TSs9CxRUicaRaamkIKp%H)V-lph#L)M&IGgko)hYP9n7ghKCpvNNddJyM4',
  'WiZ4s/A.9JpOX+myodI6pAVuL,Onk)LEeBsWfsb#f:rHjXCCgiS9j5jJt&JLP3YpR/e*hdPilSE*FHbljEl.bvZ:R*G/NAh$gySrsRq+jOa8TmjAo$tLHCE8pYU3lhsDe3DLbhjuasnJdob&f8n7L/nE9FnVN6h-A+b-V6JIlbXlnHayT-tOP-R6GEN*g(I*MkD-j!p)k%ffrbWrSjV:c6keL4mQCFlLJ9YwfwpTp.kVG,lCn,Y)QpUpkHani/LChCiae%jxQlCID:W-U*GJt-sYjQmYP8a*8Le-ShdjW9rJ',
  'ldX.s78NFmzOUSOz9ZnIRpOfiRvXISwhP*Y%uECgJZItmBmX%UqOl4VxaO9TMlbUOOQ/vJuSoiOVtcOukMHNnSR$IeFWW*DRLpM%HiTNhVv3OSDcfOrVpERmTtJxq3c:w9ySJWoao7qfrGsBPidRV!GqmPuMa+7WpKT,%QzVMbLiDN7RkUshYSSyEZS(MYLQlFvPOrO-DjsYRvlgWPCUL#qQGbOoIlRQwaXUBXwVZ(lZU/AceTvGw7Ks$OteRUpcnMLvmKU%xKrSAPiPInb-NwR!GQP&GUO$LTFel9JcjWZ:',
  'Xdp-N6B(pJCmsbj5U,AGDZKxkjlSLhJ.sA9xLGX3e:iZhDL&vRMaE99/9fajIqjMc*eeU9d9ArpfoEFej*qWG#KBRfm9JmO+tMFiGE9#FvY:uGk/P:D-d3t*pPjIS4jWkenZI6G)P9t:ei9bCC9jSchAIYtUa-KeWhY89+n*EpagoMg-qTOdF:EIuJU/uXD$X*e6IuR*Czebo7tDAunclPt-9YnhK9EsJ+GbbcR7kFK#IgIHlC9oP3K4FlNEIjV6M/GyhcFCOhj7CdoBoGg*Cfd-m-O)ihp:R-JEmKI&b5rd',
  'Xgb5W/9MsPtwAwAcqfF7sCn+F,JkJULHM#kWR9h#jHNbJtgkj99oAVd*C$AEfdP*tXINkNsJM4q$ChM:U3g:GZHClxPiIfFyp7cAJ(j4CQGppUW*hDmbmiMAEIYknECsk&X8jSsacgb.nKDlLXhaKxi,K,vSvMR.KQkfuFFWr)f7SeEeMDCAG$AYFvUiD)nAO&Q5Azpzm#nQg&DMJcMfFFoYGQJ7KKqMAJKoggt!AkETLil.ckoHl6a*AfY3O-U6HiZ;f3kCT:kFI!jyDbO7I9M)PBsUgACpHHInrSLNIWD!',
  'Vd8,q*O6gsVMV.igf$dUD#pyI:NGi/blTVXCI)kmq:eab*Q*hxk)RRYIPMI47&V7nsbQcfYYC:o$QBb/bqO.LAXSC)fnU3m-SFXiV*6/F,dvk!M+aLfjSJh+mvacUa9#jpg(hcM3OJkjZVMDm:UPcXR9Y-s&r-K7juF%dxn(UDbjXfedboQ3e-q!J-j%gzS-YOROR6YFlxdSA&F/USY:8)VAC+hlfhn*S/jsO9L/XKeqVYUHbaP,e:9.nzfXk+WURHSMdsXbe*gvQEaJbNmpC-aehiYQahY*elinpvF)J*p,',
  'XdJ-P4t!sJANCsf.j7lnpZEaJEB$JjjQU:M$hFg$JSlvtRZ5jfp,trrCNcgXAFHKQAKpH7SiJwATQ*Z+kK9xCmcicAn%LWD*i*nUdda;pNDArnO:svH&nFGzjbEQkzlBf4AJV3V9jrgkEWOlIdNguNmjs&KOk.FHorFuJaM8ScLHiUL)GnFNd*sGpyoQU,Xgp9JthAsWX.EDR7d7kYKANDL5HgIVeaKmiiefLzm)Z9jNN-GrBuoITfb.V6FkDJB(H*AQlSjHCpExOZAzp#GTPiptk$aeabZ3olR.GBldhog(',
  'WbT-N7qHAqqtrYAJm-9&Ebe5liJkh#iQIxG.LGfDCAtOc:s#hb8io9M&MWsm7xW8c)iqIrMdsfjJjVT3n&JADmhvoSN/G6FfBEncIKG$nxW;dXh9DugfTXg-rC7mmnc9oLC+PBbckFqjCzZ3mYk6H*GEP*Z,JfJZInnrAei(Qa7tsqhmR:sx7#sUEqEHm#IcsKMDogoPO3R7sbL,lCmunVDjXXp*D(kNHuJ#G9r&V+oEsRhYK4j+aakSjdj.pohiY/c-V5nkTAgGa6jyBwC$mIit9GGiJ8ECI&ExAkAng:EK',
]

export function puntsDe(xifra: number): (readonly [number, number])[] {
  const s = PUNTS[xifra] ?? ''
  return Array.from({ length: s.length / 2 }, (_, i) => [
    (LLETRES.indexOf(s.charAt(2 * i)) * 0.6) / LLETRES.length,
    (LLETRES.indexOf(s.charAt(2 * i + 1)) * 0.8) / LLETRES.length,
  ])
}
