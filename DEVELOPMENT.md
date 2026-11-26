# Continuidade e Guia de Desenvolvimento

1. **Regra de Choque:** Mantenha a regra oficial estritamente como **Data + Grupo + Turno**. Não crie novos tipos de choque nem inclua horários nessa verificação.
2. **Lotação e Relatório PDF:** A Lotação é gerada dinamicamente por grupo; nenhuma tabela permanente duplicada de lotação deve ser criada no banco. O Relatório em PDF segue o modelo de Caruaru / Lívia e é gerado 100% no cliente sem salvar arquivos no banco ou bucket.
3. **Padrão de Datas:** Todas as datas exibidas na interface do usuário (tabelas, cards, modais, drawer e PDFs) devem ser formatadas no padrão brasileiro `DD/MM/AAAA` (`pt-BR`).
4. **Variáveis de Ambiente:** Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no arquivo `.env` local. Nunca versione arquivos `.env` com valores reais.
5. **Integração Vercel:** O arquivo `vercel.json` na raiz gerencia os rewrites da SPA para a pasta `dist`.
6. **Deploy e Publicação:** Antes de qualquer commit ou push:
   ```bash
   npm run typecheck
   npm run build
   ```
7. **Escopo Preservado:** Login, usuários, perfis, permissões, isolamento por unidade, envio por e-mail, aprovação e Dashboard continuam fora do escopo desta etapa.
