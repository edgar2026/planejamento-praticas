import {useCallback, useEffect, useState} from 'react';
import {fetchCadastros, type Cadastros} from '../services/cadastros';

export function useCadastros() {
  const [cadastros, setCadastros] = useState<Cadastros | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro(null);
    try {
      setCadastros(await fetchCadastros());
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao consultar o Supabase');
      setCadastros(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return {cadastros, loading, erro, recarregar: carregar};
}
