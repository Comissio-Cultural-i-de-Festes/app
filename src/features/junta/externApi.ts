import { unwrap } from '@/lib/db'
import { supabase } from '@/lib/supabase'

/**
 * Marca o desmarca algú com a extern (migració 96). Marcar buida escola, grau i curs
 * (`profiles_extern_sense_escola`). Desmarcar no en torna cap: l'app la demanarà a la persona.
 */
export async function setExtern(userId: string, extern: boolean): Promise<void> {
  await unwrap(
    supabase
      .from('profiles')
      .update(extern ? { extern: true, escola: null, grau: null, curs: null } : { extern: false })
      .eq('id', userId)
      .select('id'),
  )
}
