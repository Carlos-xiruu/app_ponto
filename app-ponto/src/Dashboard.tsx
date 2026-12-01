// @ts-nocheck
import React, { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';
import { gerarPdfExtrato, gerarPdfGeral, nomeArquivoPdf, ehAparelhoApple, entregarPdf } from './gerarPdf';
import { MapPin, Plus, X, FileText, Send, Share2, Eye, AlertTriangle, Building2, Trash2, Search, Navigation, Loader2, ArrowLeft, Clock, ShieldCheck, Fingerprint, FileSignature, Lock, Users, User, Key, Shield, Pencil, Calendar, Filter } from 'lucide-react';

// meu componente para renderizar o link do gps transformado em endereço
const BadgeLocalizacao = ({ gps }) => {
  const [endereco, setEndereco] = useState('Buscando...');
  useEffect(() => {
    if (!gps) return;
    const [lat, lon] = gps.split(',');
    fetch(`https://photon.komoot.io/reverse?lon=${lon}&lat=${lat}`).then(res => res.json()).then(data => {
        if (data.features && data.features.length > 0) {
          const props = data.features[0].properties;
          setEndereco([props.street || props.name, props.city || props.town || props.state].filter(Boolean).join(', ') || 'Ver no mapa');
        } else setEndereco('Ver no mapa');
      }).catch(() => setEndereco('Ver no mapa')); 
  }, [gps]);
  return <a href={`https://www.google.com/maps/?q=${gps}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-2 py-1 bg-slate-800/50 hover:bg-slate-700 text-blue-400 rounded text-[11px] font-medium transition-colors border border-slate-700/50 print:hidden mt-1"><MapPin size={12} className="shrink-0" /> <span className="truncate max-w-[150px]">{endereco}</span></a>;
};

export default function Dashboard() {
  // meus estados para gerenciar os dados da tela
  const [pontosAgrupados, setPontosAgrupados] = useState([]);
  const [resumoMensal, setResumoMensal] = useState([]);
  const [funcionarios, setFuncionarios] = useState([]);
  const [obrasList, setObrasList] = useState([]); 
  const [folhasPagamento, setFolhasPagamento] = useState([]); 
  const [carregando, setCarregando] = useState(true);
  
  const [dataMinimaLog, setDataMinimaLog] = useState('');
  const [dataMaximaLog, setDataMaximaLog] = useState('');
  
  // meus controles de modais e telas por cima da principal
  const [fotoExpandida, setFotoExpandida] = useState(null);
  const [modalAberto, setModalAberto] = useState(false); 
  const [modalObraAberto, setModalObraAberto] = useState(false); 
  const [extratoSelecionado, setExtratoSelecionado] = useState(null); 
  const [certificadoSelecionado, setCertificadoSelecionado] = useState(null); 
  
  // meus estados da gestão de equipe
  const [modalEquipeAberto, setModalEquipeAberto] = useState(false);
  const [equipeCompleta, setEquipeCompleta] = useState([]);
  const [excluindoColaboradorId, setExcluindoColaboradorId] = useState(null);
  
  const [buscandoEndereco, setBuscandoEndereco] = useState(false);
  const [resultadosBusca, setResultadosBusca] = useState([]); 
  
  // meus estados de filtros e edição rápida
  const [filtroNome, setFiltroNome] = useState('');
  const [filtroData, setFiltroData] = useState('');
  const [editandoPonto, setEditandoPonto] = useState(false);

  // formulário turbinado de lançamento e edição
  const [formManual, setFormManual] = useState({ 
    funcionario_id: '', 
    tipo_lancamento: 'normal', 
    data_inicio: '', 
    data_fim: '', 
    hora_entrada: '07:00', 
    hora_saida: '17:00', 
    obra_nome: 'Lançamento Manual / Base',
    intervalo: 'auto'
  });
  
  const [formObra, setFormObra] = useState({ nome: '', gps: '', buscaEndereco: '' });

  // pego o mês atual para ser o filtro padrão logo que abre a tela
  const dataAtual = new Date();
  const mesFiltroPadrao = `${dataAtual.getFullYear()}-${String(dataAtual.getMonth() + 1).padStart(2, '0')}`;
  const [mesFiltro, setMesFiltro] = useState(mesFiltroPadrao);

  useEffect(() => { buscarDados(); }, [mesFiltro]);

  useEffect(() => {
    if (modalEquipeAberto) { buscarEquipeCompleta(); }
  }, [modalEquipeAberto]);

  // meu super motor de busca paralela
  const buscarDados = async () => {
    setCarregando(true);
    
    const [ano, mes] = mesFiltro.split('-');
    const dataInicio = new Date(ano, mes - 1, 1).toISOString();
    const dataFim = new Date(ano, mes, 0, 23, 59, 59).toISOString();

    const [
      reqPerfis,
      reqObras,
      reqFolhas,
      reqPontos
    ] = await Promise.all([
      supabase.from('perfis').select('id, nome, funcao, cpf').order('nome'),
      supabase.from('obras').select('*').order('nome'),
      supabase.from('folhas_pagamento').select('*').eq('mes_ano', mesFiltro),
      supabase.from('registros_ponto')
        .select('id, tipo_registro, data_hora, foto_url, localizacao_gps, funcionario_id, colaborador_excluido_id, obra_nome, perfis ( nome, funcao, cpf ), perfis_excluidos ( nome, funcao, cpf )')
        .gte('data_hora', dataInicio)
        .lte('data_hora', dataFim)
        .order('data_hora', { ascending: true })
    ]);

    if (reqPontos.error) { console.error(reqPontos.error); setCarregando(false); return; }

    if (reqPerfis.data) setFuncionarios(reqPerfis.data);
    if (reqObras.data) setObrasList(reqObras.data);
    if (reqFolhas.data) setFolhasPagamento(reqFolhas.data);

    const agrupamento = {};
    let maiorDataEncontrada = null;

    // organizo as batidas
    reqPontos.data.forEach((ponto) => {
      const dataObj = new Date(ponto.data_hora);
      const dataLocal = dataObj.toLocaleDateString('pt-BR');
      const horaLocal = dataObj.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const perfilRelacionado = ponto.perfis || ponto.perfis_excluidos;
      const nomeFuncionario = perfilRelacionado?.nome || 'Desconhecido';
      const cpfFuncionario = perfilRelacionado?.cpf || '';
      const cargoFuncionario = perfilRelacionado?.funcao || 'Não definida';
      const chave = `${nomeFuncionario}-${dataLocal}`;

      if (!maiorDataEncontrada || dataObj > maiorDataEncontrada) { maiorDataEncontrada = dataObj; }

      if (!agrupamento[chave]) {
        agrupamento[chave] = { 
          funcionario_id: ponto.funcionario_id || ponto.colaborador_excluido_id,
          nome: nomeFuncionario, 
          cpf: cpfFuncionario,
          cargo: cargoFuncionario, 
          data: dataLocal, 
          entrada: null, 
          saida: null, 
          minutosTrabalhadosDia: 0, 
          intervaloLabel: '-', 
          intervaloRaw: 'auto',
          isEspecial: false 
        };
      }
      
      if (['FOLGA', 'FÉRIAS', 'VIAGEM', 'ATESTADO'].includes(ponto.obra_nome)) {
        agrupamento[chave].isEspecial = ponto.obra_nome;
      }

      if (ponto.tipo_registro === 'entrada') agrupamento[chave].entrada = { hora: horaLocal, gps: ponto.localizacao_gps, foto: ponto.foto_url, rawIso: ponto.data_hora, obra: ponto.obra_nome };
      if (ponto.tipo_registro === 'saida') agrupamento[chave].saida = { hora: horaLocal, gps: ponto.localizacao_gps, foto: ponto.foto_url, rawIso: ponto.data_hora, obra: ponto.obra_nome };
    });

    const totaisMinutosMes = {};

    // a regra cirurgica do almoço do painel do gestor
    Object.values(agrupamento).forEach(dia => {
      if (!totaisMinutosMes[dia.nome]) totaisMinutosMes[dia.nome] = 0;

      if (dia.isEspecial) {
        dia.minutosTrabalhadosDia = 0;
        dia.intervaloLabel = '-';
        dia.intervaloRaw = 'auto';
      } 
      else if (dia.entrada && dia.saida) {
        const dtEnt = new Date(dia.entrada.rawIso);
        const dtSai = new Date(dia.saida.rawIso);
        let minutos = Math.max(0, Math.floor((dtSai.getTime() - dtEnt.getTime()) / 60000));
        
        // decifra o carimbo invisível
        const obraStr = dia.entrada.obra || '';
        let intervaloMinutos = null;
        let rawIntervaloLabel = 'auto';
        
        if (obraStr.includes('| Int: 90m')) { intervaloMinutos = 90; rawIntervaloLabel = '90'; }
        else if (obraStr.includes('| Int: 0m')) { intervaloMinutos = 0; rawIntervaloLabel = '0'; }
        else if (obraStr.includes('| Int: 60m')) { intervaloMinutos = 60; rawIntervaloLabel = '60'; }
        
        if (intervaloMinutos !== null) {
          minutos = Math.max(0, minutos - intervaloMinutos);
          dia.intervaloLabel = intervaloMinutos === 90 ? '12:00 às 13:30' : (intervaloMinutos === 60 ? '12:00 às 13:00' : 'Sem pausa');
        } else {
          if (dtEnt.getHours() < 12 && dtSai.getHours() >= 13) {
            minutos = Math.max(0, minutos - 60);
            dia.intervaloLabel = '12:00 às 13:00';
          } else {
            dia.intervaloLabel = 'Sem pausa';
          }
        }

        dia.intervaloRaw = rawIntervaloLabel; // gravo na memoria para o form de edição
        dia.minutosTrabalhadosDia = minutos;
        totaisMinutosMes[dia.nome] += minutos;
        
        // limpa o carimbo da tela
        dia.entrada.obra = obraStr.replace(/ \| Int: \d+m/g, '');
        if (dia.saida.obra) dia.saida.obra = dia.saida.obra.replace(/ \| Int: \d+m/g, '');
      }
    });

    // ordeno os dias de forma cronológica
    const todosPontosCronologicos = Object.values(agrupamento).sort((a, b) => {
      const [d1, m1, y1] = a.data.split('/');
      const [d2, m2, y2] = b.data.split('/');
      return new Date(`${y1}-${m1}-${d1}T00:00:00`).getTime() - new Date(`${y2}-${m2}-${d2}T00:00:00`).getTime();
    });

    setPontosAgrupados(todosPontosCronologicos);
    setDataMinimaLog(`01/${mes}/${ano}`);
    if (maiorDataEncontrada) setDataMaximaLog(maiorDataEncontrada.toLocaleDateString('pt-BR')); else setDataMaximaLog(`${mes}/${ano}`);
    
    const resumo = Object.keys(totaisMinutosMes).sort().map(nome => {
      const totalMins = totaisMinutosMes[nome];
      const diasDoFuncionario = todosPontosCronologicos.filter(p => p.nome === nome);
      return { 
        nome, 
        cpf: diasDoFuncionario[0]?.cpf || '', 
        cargo: diasDoFuncionario[0]?.cargo || 'Não definido', 
        totalMinutos: totalMins, 
        horasFormatadas: `${Math.floor(totalMins / 60)}h ${(totalMins % 60).toString().padStart(2, '0')}m`, 
        logs: diasDoFuncionario 
      };
    });
    setResumoMensal(resumo);
    setCarregando(false);
  };

  const buscarEquipeCompleta = async () => {
    const { data } = await supabase.from('perfis').select('*').order('nome');
    if (data) setEquipeCompleta(data);
  };

  const alternarPermissaoGestor = async (membro) => {
    const novoStatus = !membro.is_admin;
    const acao = novoStatus ? 'Promover a Gestor' : 'Remover o acesso de Gestor de';
    if (!window.confirm(`Você deseja ${acao} ${membro.nome}?`)) return;
    setCarregando(true);
    const { error } = await supabase.rpc('alterar_permissao_gestor', { p_colaborador_id: membro.id, p_is_admin: novoStatus });
    if (error) alert("Erro ao alterar permissão: " + error.message);
    else { alert(`Feito! Acesso atualizado.\nPeça para o colaborador fechar o app e abrir de novo.`); buscarEquipeCompleta(); buscarDados(); }
    setCarregando(false);
  };

  const excluirColaborador = async (membro) => {
    if (excluindoColaboradorId) return;
    if (!window.confirm(`⚠️ EXCLUSÃO DE CONTA ⚠️\n\nTem certeza que deseja EXCLUIR DEFINITIVAMENTE o colaborador ${membro.nome}? O acesso será removido. Os registros de ponto e folhas de pagamento serão preservados no histórico.`)) return;

    setExcluindoColaboradorId(membro.id);
    try {
      const { data, error } = await supabase.functions.invoke('excluir-colaborador', {
        body: { targetUserId: membro.id }
      });

      if (error) throw error;
      if (!data || !['deleted', 'already_deleted'].includes(data.status)) {
        throw new Error('O servidor não confirmou a exclusão do colaborador.');
      }

      setEquipeCompleta(equipe => equipe.filter(item => item.id !== membro.id));
      setFuncionarios(equipe => equipe.filter(item => item.id !== membro.id));
      await Promise.all([buscarEquipeCompleta(), buscarDados()]);
      alert(`${membro.nome} foi excluído do cadastro. O histórico foi preservado.`);
    } catch (error) {
      alert('Não foi possível excluir o colaborador. Nenhuma confirmação de sucesso foi recebida. ' + (error?.message || 'Tente novamente.'));
    } finally {
      setExcluindoColaboradorId(null);
    }
  };

  const fecharFolhaDoMes = async () => {
    if(!window.confirm(`ATENÇÃO GESTOR:\nVocê está prestes a FECHAR a folha de ${mesFiltro} para TODOS os colaboradores.\nIsso enviará o espelho de ponto deste mês para todos assinarem digitalmente pelo aplicativo.\n\nTem certeza que os registros estão corretos?`)) return;
    setCarregando(true);
    const inserts = funcionarios.map(f => ({ funcionario_id: f.id, mes_ano: mesFiltro, status: 'pendente' }));
    const { error } = await supabase.from('folhas_pagamento').upsert(inserts, { onConflict: 'funcionario_id, mes_ano', ignoreDuplicates: true });
    if(error) alert('Erro ao fechar a folha: ' + error.message); else alert('Folha fechada com sucesso! Os colaboradores foram notificados.');
    buscarDados();
  };

  const fecharFolhaIndividual = async (funcionarioId, funcionarioNome) => {
    if(!window.confirm(`ATENÇÃO GESTOR:\nVocê está prestes a FECHAR a folha de ${mesFiltro} APENAS para o colaborador(a) ${funcionarioNome}.\n\nTem certeza que os registros deste funcionário estão corretos?`)) return;
    setCarregando(true);
    const { error } = await supabase.from('folhas_pagamento').upsert({
      funcionario_id: funcionarioId,
      mes_ano: mesFiltro,
      status: 'pendente'
    }, { onConflict: 'funcionario_id, mes_ano', ignoreDuplicates: true });
    
    if(error) alert('Erro ao fechar a folha: ' + error.message); else alert(`Folha de ${funcionarioNome} fechada e enviada para assinatura!`);
    buscarDados();
  };

  // === BOTÃO DE SALVAÇÃO: ESTORNAR FECHAMENTO ===
  const estornarFechamentoDoMes = async () => {
    if(!window.confirm(`⚠️ CUIDADO: Deseja CANCELAR o fechamento da folha de ${mesFiltro}?\n\nIsso apagará todas as assinaturas digitais já feitas neste mês e reabrirá o espelho para edição. Use apenas em caso de acidente.`)) return;
    setCarregando(true);
    try {
      const { error } = await supabase.rpc('reabrir_folha_mes', { p_mes_ano: mesFiltro });
      if (error) alert('Erro ao reabrir: ' + error.message);
      else {
        await buscarDados();
        alert('Folha reaberta com sucesso! As assinaturas deste mês foram canceladas.');
      }
    } finally {
      setCarregando(false);
    }
  };

  const enviarRelatorioGeralWhats = () => {
    const [ano, mes] = mesFiltro.split('-'); let texto = `*📊 RELATÓRIO MENSAL DE HORAS - ${mes}/${ano}*\n\n`;
    resumoMensal.forEach(r => { texto += `👤 *${r.nome}* (${r.cargo})\n⏱️ Total: *${r.horasFormatadas}*\n\n`; });
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(texto + '_Gerado via PontoSeguro._')}`, '_blank');
  };

  const enviarExtratoIndividualWhats = (funcionario) => {
    const [ano, mes] = mesFiltro.split('-');
    let texto = `*📄 EXTRATO DE HORAS - COMPETÊNCIA ${mes}/${ano}*\n\n*Colaborador:* ${funcionario.nome}\n*Total Acumulado:* ${funcionario.horasFormatadas}\n\n*Detalhamento:*\n`;
    funcionario.logs.forEach(l => {
      texto += `📅 ${l.data} | ${l.isEspecial
        ? `🌟 ${l.isEspecial}`
        : `🟢 ${l.entrada ? l.entrada.hora : '-'} | 🔴 ${l.saida ? l.saida.hora : '-'} (${l.minutosTrabalhadosDia > 0 ? `${Math.floor(l.minutosTrabalhadosDia / 60)}h` : '-'})`
      }\n`;
    });
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(texto)}`, '_blank');
  };

  // No iPhone/iPad o window.print() não gera PDF (e nem abre com o app instalado na tela
  // inicial), então lá o PDF é montado como arquivo e entregue pela folha de compartilhamento.
  // extrato = colaborador selecionado; null = relatório geral do filtro atual.
  const exportarPdf = async (extrato) => {
    if (!ehAparelhoApple()) {
      if (extrato) { window.print(); return; }
      setExtratoSelecionado(null);
      setTimeout(() => window.print(), 100);
      return;
    }

    try {
      const [ano, mes] = mesFiltro.split('-');
      const bytes = extrato
        ? gerarPdfExtrato({ competencia: `${mes}/${ano}`, extrato })
        : gerarPdfGeral({ inicio: dataMinimaLog, fim: dataMaximaLog, funcionarios: resumoFiltrado });
      const nomeArquivo = extrato
        ? nomeArquivoPdf('folha-ponto', extrato.nome, mesFiltro)
        : nomeArquivoPdf('relatorio-fechamento', mesFiltro);
      await entregarPdf(bytes, nomeArquivo);
    } catch (erro) {
      console.error(erro);
      alert('Não foi possível gerar o PDF. ' + (erro?.message || 'Tente novamente.'));
    }
  };

  const abrirEdicaoPonto = (linha) => {
    const [d, m, y] = linha.data.split('/');
    const dataIso = `${y}-${m}-${d}`;

    let tipo = 'normal';
    if (linha.isEspecial === 'FOLGA') tipo = 'folga';
    else if (linha.isEspecial === 'FÉRIAS') tipo = 'ferias';
    else if (linha.isEspecial === 'VIAGEM') tipo = 'viagem';
    else if (linha.isEspecial === 'ATESTADO') tipo = 'atestado';

    setFormManual({
      funcionario_id: linha.funcionario_id,
      tipo_lancamento: tipo,
      data_inicio: dataIso,
      data_fim: dataIso, 
      hora_entrada: linha.entrada?.hora || '07:00',
      hora_saida: linha.saida?.hora || '17:00',
      obra_nome: linha.isEspecial ? linha.isEspecial : (linha.entrada?.obra || linha.saida?.obra || 'Lançamento Manual / Base'),
      intervalo: linha.intervaloRaw || 'auto'
    });
    
    setEditandoPonto(true);
    setModalAberto(true);
  };

  const fecharModalManual = () => {
    setModalAberto(false);
    setEditandoPonto(false);
    setFormManual({ funcionario_id: '', tipo_lancamento: 'normal', data_inicio: '', data_fim: '', hora_entrada: '07:00', hora_saida: '17:00', obra_nome: 'Lançamento Manual / Base', intervalo: 'auto' });
  }

  // lançador de pontos blindado contra o fuso horario
  const lancarPontoManual = async (e) => {
    e.preventDefault(); 
    setCarregando(true);

    const [anoIni, mesIni, diaIni] = formManual.data_inicio.split('-');
    const dataInicioUtc = new Date(anoIni, mesIni - 1, diaIni, 0, 0, 0).toISOString();
    
    const dataFinalRef = formManual.data_fim || formManual.data_inicio;
    const [anoFim, mesFim, diaFim] = dataFinalRef.split('-');
    const dataFimUtc = new Date(anoFim, mesFim - 1, diaFim, 23, 59, 59).toISOString();

    const { data: registrosExistentes } = await supabase
      .from('registros_ponto')
      .select('id')
      .eq('funcionario_id', formManual.funcionario_id)
      .gte('data_hora', dataInicioUtc)
      .lte('data_hora', dataFimUtc);

    if (registrosExistentes && registrosExistentes.length > 0) {
      let mensagem = `⚠️ ATENÇÃO!\n\nJá existem registros para este colaborador dentro do período informado.\n\nDeseja SUBSTITUIR tudo o que estiver lançado nestes dias pelos novos dados?`;
      if (editandoPonto) {
        mensagem = `CONFIRMAÇÃO DE EDIÇÃO\n\nVocê está alterando os horários ou regras deste dia.\nDeseja salvar as novas informações e recalcular a jornada automaticamente?`;
      }

      const confirma = window.confirm(mensagem);
      if (!confirma) { setCarregando(false); return; }

      const idsParaDeletar = registrosExistentes.map(r => r.id);
      const { error: deleteError } = await supabase.from('registros_ponto').delete().in('id', idsParaDeletar);
      if (deleteError) { alert("Erro ao limpar os dias antigos: " + deleteError.message); setCarregando(false); return; }
    }

    const batidasMassa = [];
    let currentDate = new Date(anoIni, mesIni - 1, diaIni);
    const endDate = new Date(anoFim, mesFim - 1, diaFim);

    let sufixoObra = '';
    if (formManual.intervalo !== 'auto') {
       sufixoObra = ` | Int: ${formManual.intervalo}m`;
    }

    while (currentDate <= endDate) {
      const y = currentDate.getFullYear();
      const m = currentDate.getMonth();
      const d = currentDate.getDate();
      
      if (formManual.tipo_lancamento === 'normal') {
        const [hE, mE] = formManual.hora_entrada.split(':');
        const [hS, mS] = formManual.hora_saida.split(':');
        
        const dataEntradaUtc = new Date(y, m, d, parseInt(hE), parseInt(mE), 0).toISOString();
        const dataSaidaUtc = new Date(y, m, d, parseInt(hS), parseInt(mS), 0).toISOString();
        const obraFinal = formManual.obra_nome + sufixoObra;

        batidasMassa.push({ funcionario_id: formManual.funcionario_id, tipo_registro: 'entrada', data_hora: dataEntradaUtc, obra_nome: obraFinal });
        batidasMassa.push({ funcionario_id: formManual.funcionario_id, tipo_registro: 'saida', data_hora: dataSaidaUtc, obra_nome: obraFinal });
      } else {
        const labelEspecial = formManual.tipo_lancamento === 'folga' ? 'FOLGA' : formManual.tipo_lancamento === 'ferias' ? 'FÉRIAS' : formManual.tipo_lancamento === 'atestado' ? 'ATESTADO' : 'VIAGEM';
        const horaGenerica = new Date(y, m, d, 0, 0, 0).toISOString();
        
        batidasMassa.push({ funcionario_id: formManual.funcionario_id, tipo_registro: 'entrada', data_hora: horaGenerica, obra_nome: labelEspecial });
        batidasMassa.push({ funcionario_id: formManual.funcionario_id, tipo_registro: 'saida', data_hora: horaGenerica, obra_nome: labelEspecial });
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }

    const { error } = await supabase.from('registros_ponto').insert(batidasMassa);
    if (!error) { 
      fecharModalManual(); 
      // o delay salvador para não bugar a tabela
      setTimeout(() => { buscarDados(); }, 800); 
    } else { 
      alert("Erro ao lançar pontos."); 
      setCarregando(false);
    }
  };

  const buscarCoordenadasPorEndereco = async () => {
    if (!formObra.buscaEndereco) return;
    setBuscandoEndereco(true);
    try {
      const data = await (await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(formObra.buscaEndereco)}&limit=5`)).json();
      if (data.features?.length > 0) setResultadosBusca(data.features); else { alert('Endereço não localizado.'); setResultadosBusca([]); }
    } catch (err) { alert('Erro de conexão com o satélite.'); }
    setBuscandoEndereco(false);
  };

  const pegarLocalizacaoParaObra = () => navigator.geolocation.getCurrentPosition((pos) => setFormObra({...formObra, gps: `${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`}), () => alert("Permita o uso do GPS."));

  const salvarNovaObra = async (e) => {
    e.preventDefault(); setCarregando(true);
    const { error } = await supabase.from('obras').insert({ nome: formObra.nome, localizacao_gps: formObra.gps });
    if (!error) { setFormObra({ nome: '', gps: '', buscaEndereco: '' }); buscarDados(); } else alert(`Erro ao cadastrar obra.`);
  };

  const apagarObra = async (idObra) => {
    if(!window.confirm('Tem certeza?')) return;
    setObrasList(prev => prev.filter(obra => obra.id !== idObra));
    await supabase.from('obras').delete().eq('id', idObra); buscarDados();
  };

  let resumoFiltrado = resumoMensal;

  if (filtroNome) {
    resumoFiltrado = resumoFiltrado.filter(r => r.nome === filtroNome);
  }

  if (filtroData) {
    const [y, m, d] = filtroData.split('-');
    const dataFormatada = `${d}/${m}/${y}`;
    resumoFiltrado = resumoFiltrado.map(r => ({
      ...r,
      logs: r.logs.filter(l => l.data === dataFormatada)
    })).filter(r => r.logs.length > 0);
  }

  const nomesComPontos = resumoMensal.map(r => r.nome);

  return (
    <div className="min-h-screen bg-[#020617] font-['Inter'] text-slate-100">
      
      <style>
        {`
            html, body { touch-action: pan-y; overscroll-behavior-y: none; -webkit-user-select: none; user-select: none; }
            input, select, textarea { font-size: 16px !important; -webkit-user-select: auto; user-select: auto; }

            @media print {
              @page { size: ${extratoSelecionado ? 'A4 portrait' : 'A4 portrait'}; margin: 10mm; }
              html, body, #root, main, .min-h-screen { background: white !important; color: black !important; display: block !important; position: relative !important; width: 100% !important; height: auto !important; min-height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; box-sizing: border-box !important; }
              * { -webkit-print-color-adjust: exact; print-color-adjust: exact; box-shadow: none !important; color: black !important; box-sizing: border-box !important; }
              header, .tela-interativa, .modais-extracao { display: none !important; }
              .area-impressao { display: block !important; position: relative !important; width: 100% !important; height: auto !important; overflow: visible !important; background: white !important; padding: 10mm !important; }
              .pdf-table { width: 100% !important; border-collapse: collapse !important; margin-top: 15px !important; page-break-inside: auto !important; }
              .pdf-table th { border: 1px solid #cbd5e1 !important; padding: 8px 10px !important; font-size: 10px !important; background-color: #f1f5f9 !important; text-transform: uppercase !important; font-weight: bold !important; text-align: left !important; }
              tr { page-break-inside: avoid !important; break-inside: avoid !important; -webkit-column-break-inside: avoid !important; page-break-after: auto !important; }
              .pdf-table td { border: 1px solid #cbd5e1 !important; padding: 8px 10px !important; font-size: 11px !important; vertical-align: middle !important; page-break-inside: avoid !important; break-inside: avoid !important; }
              thead { display: table-header-group !important; } tfoot { display: table-footer-group !important; }
              .pdf-title { font-family: 'Montserrat', sans-serif !important; font-weight: bold !important; font-size: 18px !important; margin: 0 0 5px 0 !important; text-transform: uppercase !important; border-bottom: 2px solid #cbd5e1 !important; padding-bottom: 8px !important; }
              .pdf-subtitle { font-size: 11px !important; color: #475569 !important; margin: 6px 0 15px 0 !important; }
              .pdf-section { font-family: 'Montserrat', sans-serif !important; font-weight: bold !important; font-size: 12px !important; border-bottom: 1px solid #cbd5e1 !important; padding-bottom: 4px !important; margin-top: 20px !important; margin-bottom: 8px !important; text-transform: uppercase !important; page-break-inside: avoid !important; break-inside: avoid !important; }
              .pdf-box { border: 1px solid #cbd5e1 !important; padding: 12px !important; margin-top: 15px !important; display: flex !important; justify-content: space-between !important; background-color: #f8fafc !important; page-break-inside: avoid !important; break-inside: avoid !important; }
              .certificado-container { border: 4px double #1e293b !important; padding: 40px !important; border-radius: 10px !important; page-break-inside: avoid !important; break-inside: avoid !important; }
              .certificado-header { text-align: center !important; margin-bottom: 30px !important; }
              .certificado-body { line-height: 1.8 !important; font-size: 12px !important; margin-bottom: 30px !important; text-align: justify !important;}
              .certificado-hash { font-family: monospace !important; background: #f1f5f9 !important; padding: 15px !important; border: 1px solid #cbd5e1 !important; word-wrap: break-word !important; font-size: 10px !important; }
              .extrato-compacto { page-break-after: always; break-after: page; } 
              .extrato-compacto .pdf-title { font-size: 16px !important; margin-bottom: 2px !important; padding-bottom: 4px !important; }
              .extrato-compacto .pdf-subtitle { margin-bottom: 8px !important; font-size: 10px !important; }
              .extrato-compacto .pdf-section { margin-top: 8px !important; padding-bottom: 2px !important; margin-bottom: 4px !important; font-size: 10px !important; }
              .extrato-compacto .pdf-table { margin-top: 4px !important; }
              .extrato-compacto .pdf-table th { padding: 4px 6px !important; font-size: 9px !important; }
              .extrato-compacto .pdf-table td { padding: 4px 6px !important; font-size: 10px !important; }
              .extrato-compacto .pdf-box { margin-top: 8px !important; padding: 6px 12px !important; }
            }
        `}
      </style>

      <div className="modais-extracao">
        {modalEquipeAberto && (
          <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 print:hidden">
            <div className="bg-[#0f172a] border border-slate-700 rounded-3xl w-full max-w-3xl p-6 md:p-8 shadow-2xl relative max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95">
              <button onClick={() => setModalEquipeAberto(false)} className="absolute top-4 right-4 text-slate-400 hover:text-white p-3 rounded-xl hover:bg-slate-800 transition-colors z-50"><X size={24} /></button>
              
              <div className="mb-6 border-b border-slate-800 pb-4 pr-8">
                 <h2 className="text-2xl font-bold font-['Montserrat'] text-white flex items-center gap-2"><Users size={28} className="text-blue-400" /> Gestão de Equipe</h2>
                 <p className="text-sm text-slate-400 mt-1">Conceda permissões de Gestor ou exclua contas de colaboradores desligados.</p>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                {carregando ? (
                  <div className="flex justify-center py-10"><Loader2 size={32} className="animate-spin text-blue-500"/></div>
                ) : (
                  <div className="flex flex-col gap-3">
                     {equipeCompleta.map(membro => (
                       <div key={membro.id} className="bg-slate-900/80 border border-slate-700/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-800 transition-colors group">
                          <div>
                             <span className="block text-sm font-bold text-slate-100">{membro.nome}</span>
                             <span className="block text-[11px] text-slate-400 font-mono mt-1">{membro.cpf ? `CPF: ${membro.cpf}` : 'Sem CPF'} • {membro.funcao || 'Sem função'}</span>
                          </div>
                          
                          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                             {membro.is_admin ? (
                               <span className="px-3 py-1.5 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5"><Shield size={14}/> Gestor</span>
                             ) : (
                               <span className="px-3 py-1.5 bg-slate-800 text-slate-400 border border-slate-700 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5"><User size={14}/> Comum</span>
                             )}

                             <div className="h-8 w-px bg-slate-700 mx-1 hidden sm:block"></div>

                             <button onClick={() => alternarPermissaoGestor(membro)} title={membro.is_admin ? "Remover acesso de Gestor" : "Tornar Gestor do Sistema"} className={`p-2.5 rounded-lg transition-colors flex items-center gap-2 ${membro.is_admin ? 'bg-amber-500/10 text-amber-500 hover:bg-amber-500 hover:text-white' : 'bg-blue-500/10 text-blue-400 hover:bg-blue-500 hover:text-white'}`}>
                                <Key size={18} />
                             </button>

                             <button onClick={() => excluirColaborador(membro)} disabled={Boolean(excluindoColaboradorId)} title="Excluir conta e preservar histórico" className="p-2.5 bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white rounded-lg transition-colors flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50">
                                {excluindoColaboradorId === membro.id ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={18} />}
                             </button>
                          </div>
                       </div>
                     ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {fotoExpandida && (
          <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"><div className="relative max-w-xl w-full flex flex-col items-center"><button onClick={() => setFotoExpandida(null)} className="absolute -top-12 right-0 p-3 bg-slate-800 hover:bg-slate-700 rounded-full text-white z-50"><X size={24} /></button><img src={fotoExpandida} loading="lazy" alt="Auditoria" className="w-full h-auto max-h-[80vh] object-cover rounded-2xl border-4 border-slate-700" /></div></div>
        )}

        {extratoSelecionado && (
          <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 print:hidden">
            <div className="bg-[#0f172a] border border-slate-700 rounded-3xl w-full max-w-4xl p-6 md:p-8 shadow-2xl relative max-h-[95vh] overflow-y-auto custom-scrollbar">
              <button onClick={() => setExtratoSelecionado(null)} className="absolute top-4 right-4 text-slate-400 hover:text-white p-3 rounded-xl hover:bg-slate-800 transition-colors z-50"><X size={24} /></button>
              
              <div className="flex items-center gap-3 mb-6 border-b border-slate-800 pb-4">
                 <FileText size={28} className="text-blue-400" />
                 <div>
                    <h2 className="text-xl md:text-2xl font-bold font-['Montserrat'] text-white">Documento Oficial de Jornada</h2>
                    <p className="text-xs text-slate-400">Extrato Mensal e Laudo de Assinatura (Lei 14.063/2020)</p>
                 </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 bg-slate-900/50 p-5 rounded-2xl border border-slate-800 mt-2"><div><span className="block text-xs text-slate-500 uppercase tracking-wider font-semibold mb-1">Colaborador</span><span className="font-bold text-slate-200 text-lg">{extratoSelecionado.nome}</span></div><div><span className="block text-xs text-slate-500 uppercase tracking-wider font-semibold mb-1">Função / Cargo</span><span className="font-bold text-slate-200 text-lg">{extratoSelecionado.cargo}</span></div></div>
              
              <div className="border border-slate-800 rounded-2xl overflow-hidden mb-6 shadow-lg">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse min-w-[750px]">
                    <thead>
                      <tr className="bg-slate-900/80 border-b border-slate-800">
                        <th className="p-4 text-slate-400 font-semibold uppercase text-xs tracking-wider whitespace-nowrap">Data</th>
                        <th className="p-4 text-slate-400 font-semibold uppercase text-xs tracking-wider">Obra / Local</th>
                        <th className="p-4 text-slate-400 font-semibold uppercase text-xs tracking-wider">Entrada</th>
                        <th className="p-4 text-slate-400 font-semibold uppercase text-xs tracking-wider">Intervalo</th>
                        <th className="p-4 text-slate-400 font-semibold uppercase text-xs tracking-wider">Saída</th>
                        <th className="p-4 text-slate-400 font-semibold uppercase text-xs tracking-wider text-right">Jornada</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {extratoSelecionado.logs.map((l, i) => (
                        <tr key={i} className="hover:bg-slate-800/30 transition-colors">
                          <td className="p-4 font-medium text-slate-200 whitespace-nowrap">{l.data}</td>
                          
                          {l.isEspecial ? (
                            <>
                              <td className="p-4 text-xs font-bold text-amber-400 uppercase tracking-wider">{l.isEspecial}</td>
                              <td className="p-4 text-slate-600">-</td>
                              <td className="p-4 text-slate-600">-</td>
                              <td className="p-4 text-slate-600">-</td>
                              <td className="p-4 text-slate-600 text-right">-</td>
                            </>
                          ) : (
                            <>
                              <td className="p-4 text-[11px] text-blue-400 font-medium"><span className="flex items-center gap-1.5"><Building2 size={12}/> {l.entrada?.obra || l.saida?.obra || '-'}</span></td>
                              <td className="p-4 text-emerald-400 font-bold">{l.entrada ? l.entrada.hora : '-'}</td>
                              <td className="p-4 text-slate-400 text-xs whitespace-nowrap">{l.saida ? (l.intervaloLabel || 'Sem pausa') : '-'}</td>
                              <td className="p-4 text-slate-300 font-bold">{l.saida ? l.saida.hora : '-'}</td>
                              <td className="p-4 font-mono font-bold text-right text-blue-400">
                                {l.minutosTrabalhadosDia > 0 ? `${Math.floor(l.minutosTrabalhadosDia / 60)}h ${(l.minutosTrabalhadosDia % 60).toString().padStart(2, '0')}m` : '-'}
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              
              <div className="flex justify-between items-center bg-gradient-to-r from-slate-900 to-[#0f172a] p-5 rounded-2xl border border-blue-900/30 mb-8 shadow-inner">
                 <span className="text-sm font-bold text-slate-400 uppercase tracking-wider">Saldo Acumulado:</span>
                 <span className="text-3xl font-black text-blue-400 font-mono">{extratoSelecionado.horasFormatadas}</span>
              </div>
              
              {extratoSelecionado.folha?.status === 'assinado' && (
                <div className="mb-8 p-6 bg-slate-900/50 border border-slate-700 rounded-2xl">
                  <div className="flex flex-col items-center mb-6 border-b border-slate-800 pb-6">
                     <ShieldCheck size={40} className="text-emerald-500 mb-2" />
                     <h3 className="text-xl font-bold font-['Montserrat'] text-emerald-400 text-center uppercase tracking-wider">Laudo de Autenticidade</h3>
                     <p className="text-xs text-slate-400 mt-1">O documento acima foi conferido e assinado digitalmente pelo colaborador.</p>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                     <div className="bg-[#020617] p-4 rounded-xl border border-slate-800">
                        <span className="block text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">CPF do Assinante</span>
                        <span className="font-mono text-slate-200">{extratoSelecionado.folha.perfis?.cpf || extratoSelecionado.cpf || 'Não registrado'}</span>
                     </div>
                     <div className="bg-[#020617] p-4 rounded-xl border border-slate-800">
                        <span className="block text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">Data/Hora da Assinatura</span>
                        <span className="font-bold text-slate-200">{new Date(extratoSelecionado.folha.data_assinatura).toLocaleString('pt-BR')}</span>
                     </div>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                     <div className="bg-[#020617] p-4 rounded-xl border border-slate-800">
                        <span className="block text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">Rastreamento IP</span>
                        <span className="font-mono text-xs text-blue-400">{extratoSelecionado.folha.ip_assinatura || 'Não registrado'}</span>
                     </div>
                     <div className="bg-[#020617] p-4 rounded-xl border border-slate-800">
                        <span className="block text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1">Coordenada GPS do Aceite</span>
                        <span className="font-mono text-xs text-blue-400">{extratoSelecionado.folha.gps_assinatura || 'Não registrado'}</span>
                     </div>
                  </div>

                  <div className="bg-[#020617] p-4 rounded-xl border border-emerald-900/50">
                     <span className="block text-[10px] text-slate-400 uppercase tracking-widest font-bold mb-1 flex items-center gap-1.5"><Lock size={12}/> Hash Criptográfico (Imutabilidade)</span>
                     <span className="font-mono text-[10px] text-emerald-400/80 break-all">{extratoSelecionado.folha.hash_auditoria}</span>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                 <button onClick={() => setExtratoSelecionado(null)} className="w-full sm:w-auto px-6 flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-white font-bold py-4 rounded-xl transition-all border border-slate-700"><ArrowLeft size={20} /> Voltar</button>
                 <button onClick={() => exportarPdf(extratoSelecionado)} className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-blue-900/20"><FileText size={20} /> Baixar PDF Unificado</button>
                 <button onClick={() => enviarExtratoIndividualWhats(extratoSelecionado)} className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-emerald-900/20"><Send size={20} /> Enviar p/ WhatsApp</button>
              </div>
            </div>
          </div>
        )}

        {/* formulário com seletor de almoço */}
        {modalAberto && (
          <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 print:hidden">
            <div className="bg-[#0f172a] border border-slate-700 rounded-2xl w-full max-w-md p-6 shadow-2xl relative">
              <button onClick={fecharModalManual} className="absolute top-4 right-4 text-slate-400 hover:text-white p-3 rounded-xl hover:bg-slate-800 transition-colors z-50"><X size={20} /></button>
              <h2 className="text-xl font-bold mb-6 font-['Montserrat'] mt-2 flex items-center gap-2">
                {editandoPonto ? <><Pencil size={24} className="text-blue-400"/> Editar Ponto</> : <><Plus size={24} className="text-emerald-400"/> Lançamento Manual</>}
              </h2>
              <form onSubmit={lancarPontoManual} className="flex flex-col gap-4">
                
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Colaborador</label>
                  <select required disabled={editandoPonto} value={formManual.funcionario_id} onChange={e => setFormManual({...formManual, funcionario_id: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-white focus:border-blue-500 outline-none disabled:opacity-50">
                    <option value="">Selecione...</option>
                    {funcionarios.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Tipo de Lançamento</label>
                  <select required value={formManual.tipo_lancamento} onChange={e => setFormManual({...formManual, tipo_lancamento: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-white focus:border-blue-500 outline-none font-semibold">
                    <option value="normal">Dia de Trabalho Normal</option>
                    <option value="folga">Lançar Folga</option>
                    <option value="ferias">Lançar Férias</option>
                    <option value="viagem">Lançar Viagem Corporativa</option>
                    <option value="atestado">Lançar Atestado</option>
                  </select>
                </div>
                
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <label className="text-xs text-slate-400 mb-1 block">Data Início</label>
                    <input type="date" required disabled={editandoPonto} value={formManual.data_inicio} onChange={e => setFormManual({...formManual, data_inicio: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-white [color-scheme:dark] focus:border-blue-500 outline-none disabled:opacity-50" />
                  </div>
                  <div className="flex-1">
                    <label className="text-xs text-slate-400 mb-1 block">Data Fim <span className="text-[9px] text-slate-500">(Opcional)</span></label>
                    <input type="date" disabled={editandoPonto} value={formManual.data_fim} onChange={e => setFormManual({...formManual, data_fim: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-white [color-scheme:dark] focus:border-blue-500 outline-none disabled:opacity-50" />
                  </div>
                </div>

                {formManual.tipo_lancamento === 'normal' && (
                  <div className="animate-in fade-in slide-in-from-top-2 flex flex-col gap-4">
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">Obra / Local</label>
                      <select required value={formManual.obra_nome} onChange={e => setFormManual({...formManual, obra_nome: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-white focus:border-blue-500 outline-none">
                        <option value="Lançamento Manual / Base">Manual / Base</option>
                        {obrasList.map(o => <option key={o.id} value={o.nome}>{o.nome}</option>)}
                      </select>
                    </div>
                    
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">Desconto de Intervalo (Almoço)</label>
                      <select value={formManual.intervalo} onChange={e => setFormManual({...formManual, intervalo: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-amber-400 focus:border-blue-500 outline-none font-semibold">
                        <option value="auto">Automático (Regra CLT: 12h às 13h)</option>
                        <option value="90">Especial (1h 30m de pausa)</option>
                        <option value="0">Sem Desconto (Trabalho Direto)</option>
                        <option value="60">Forçar 1 Hora de Pausa</option>
                      </select>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4 mt-2">
                      <div className="flex-1">
                        <label className="text-xs text-slate-400 mb-1 block">Hora da Entrada</label>
                        <input type="time" required value={formManual.hora_entrada} onChange={e => setFormManual({...formManual, hora_entrada: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-white [color-scheme:dark] focus:border-blue-500 outline-none" />
                      </div>
                      <div className="flex-1">
                        <label className="text-xs text-slate-400 mb-1 block">Hora da Saída</label>
                        <input type="time" required value={formManual.hora_saida} onChange={e => setFormManual({...formManual, hora_saida: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-white [color-scheme:dark] focus:border-blue-500 outline-none" />
                      </div>
                    </div>
                  </div>
                )}

                <button type="submit" disabled={carregando} className={`mt-4 w-full text-white font-bold py-3.5 rounded-xl transition-colors ${editandoPonto ? 'bg-blue-600 hover:bg-blue-500 shadow-blue-900/20' : 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-900/20'} shadow-lg`}>
                  {carregando ? <Loader2 className="animate-spin mx-auto" size={20} /> : (editandoPonto ? 'Salvar Alterações' : 'Processar Registros')}
                </button>
              </form>
            </div>
          </div>
        )}

        {modalObraAberto && (
          <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 print:hidden">
            <div className="bg-[#0f172a] border border-slate-700 rounded-3xl w-full max-w-4xl p-6 md:p-8 shadow-2xl relative flex flex-col md:flex-row gap-8 max-h-[90vh] overflow-y-auto">
              <button onClick={() => setModalObraAberto(false)} className="absolute top-4 right-4 text-slate-400 hover:text-white p-3 rounded-xl hover:bg-slate-800 transition-colors z-50"><X size={24} /></button>
              <div className="flex-1 md:border-r border-slate-800 pb-6 md:pb-0 md:pr-8 mt-4 md:mt-0">
                <h2 className="text-2xl font-bold mb-2 font-['Montserrat'] text-white flex items-center gap-2"><Building2 size={24} className="text-blue-400" /> Gestão de Obras</h2>
                <form onSubmit={salvarNovaObra} className="flex flex-col gap-4">
                  <div><label className="text-xs text-slate-400 mb-1.5 block font-semibold uppercase tracking-wider">Nome</label><input type="text" required value={formObra.nome} onChange={e => setFormObra({...formObra, nome: e.target.value})} className="w-full bg-[#020617] border border-slate-700 rounded-xl p-3.5 text-sm text-white focus:border-blue-500 outline-none transition-colors" /></div>
                  <div className="relative">
                    <label className="text-xs text-slate-400 mb-1.5 block font-semibold uppercase tracking-wider">Buscar Endereço</label>
                    <div className="flex gap-2 relative">
                      <input type="text" value={formObra.buscaEndereco || ''} onChange={e => { setFormObra({...formObra, buscaEndereco: e.target.value}); if (e.target.value === '') setResultadosBusca([]); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); buscarCoordenadasPorEndereco(); } }} className="flex-1 bg-[#020617] border border-slate-700 rounded-xl p-3.5 text-sm text-white focus:border-blue-500 outline-none transition-colors" />
                      <button type="button" onClick={buscarCoordenadasPorEndereco} disabled={buscandoEndereco || !formObra.buscaEndereco} className="bg-blue-600 hover:bg-blue-500 text-white px-5 rounded-xl transition-all shadow-md disabled:opacity-50 flex items-center justify-center shrink-0">{buscandoEndereco ? <Loader2 size={20} className="animate-spin" /> : <Search size={20} />}</button>
                    </div>
                    {resultadosBusca.length > 0 && (
                      <div className="absolute top-full left-0 w-full mt-2 bg-[#1e293b] border border-slate-600 rounded-xl shadow-2xl z-50 overflow-hidden">
                        <ul className="max-h-48 overflow-y-auto py-2">
                          {resultadosBusca.map((end, i) => (
                            <li key={i} onClick={() => { setFormObra({...formObra, gps: `${end.geometry.coordinates[1].toFixed(6)},${end.geometry.coordinates[0].toFixed(6)}`, buscaEndereco: end.properties.name}); setResultadosBusca([]); }} className="p-3.5 text-xs text-slate-300 hover:bg-blue-600/20 cursor-pointer">{end.properties.name}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  <button type="button" onClick={pegarLocalizacaoParaObra} className="w-full flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 py-3.5 rounded-xl text-sm font-semibold transition-all shadow-sm"><Navigation size={18} className="text-emerald-400" /> Usar meu GPS atual</button>
                  <div><label className="text-xs text-slate-500 mb-1.5 block font-medium uppercase tracking-wider">Coordenada Matemática</label><input type="text" required value={formObra.gps} onChange={e => setFormObra({...formObra, gps: e.target.value})} className="w-full bg-[#020617]/50 border border-slate-800 rounded-xl p-3.5 text-sm text-blue-400 font-mono outline-none" /></div>
                  <button type="submit" disabled={carregando} className="mt-2 w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-emerald-900/20">Cadastrar Obra</button>
                </form>
              </div>
              <div className="flex-1 flex flex-col mt-4 md:mt-0">
                <h3 className="text-sm font-bold text-slate-300 mb-4 flex items-center gap-2">Obras Ativas ({obrasList.length})</h3>
                <div className="flex flex-col gap-3 max-h-[450px] overflow-y-auto pr-2 custom-scrollbar">
                  {obrasList.map(obra => (
                    <div key={obra.id} className="bg-slate-900/80 hover:bg-slate-800/80 border border-slate-700/60 rounded-xl p-4 flex justify-between items-center transition-colors group"><div className="overflow-hidden"><span className="block text-sm font-bold text-slate-100 truncate">{obra.nome}</span><span className="block text-[11px] text-slate-400 font-mono mt-1"><MapPin size={10} className="inline text-blue-500" /> {obra.localizacao_gps}</span></div><button type="button" onClick={() => apagarObra(obra.id)} className="p-2.5 bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white rounded-lg transition-colors ml-3"><Trash2 size={16} /></button></div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="tela-interativa p-4 md:p-8 max-w-[1200px] mx-auto relative z-10">
        <div className="block">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-5">
            <div><h1 className="font-['Montserrat'] text-2xl md:text-3xl font-bold text-white mb-1">Painel de Fechamento</h1><p className="text-slate-400 text-sm">Gestão de horas, equipe e auditoria de assinaturas.</p></div>
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full md:w-auto">
              
              <button onClick={() => setModalEquipeAberto(true)} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3.5 bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 border border-blue-500/30 font-bold text-sm rounded-xl transition-all shadow-sm"><Users size={18} /> Equipe</button>
              
              <button onClick={fecharFolhaDoMes} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm rounded-xl transition-all shadow-lg shadow-emerald-900/30"><FileSignature size={18} /> Fechar Mês</button>
              
              {folhasPagamento.length > 0 && (
                <button onClick={estornarFechamentoDoMes} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3.5 bg-red-600/10 hover:bg-red-600/20 text-red-400 border border-red-500/30 font-bold text-sm rounded-xl transition-all shadow-sm"><Trash2 size={18} /> Reabrir Mês</button>
              )}

              <button onClick={() => { setFormManual({ funcionario_id: '', tipo_lancamento: 'normal', data_inicio: '', data_fim: '', hora_entrada: '07:00', hora_saida: '17:00', obra_nome: 'Lançamento Manual / Base', intervalo: 'auto' }); setEditandoPonto(false); setModalAberto(true); }} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3.5 bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700/60 font-semibold text-sm rounded-xl transition-all shadow-sm"><Plus size={18} /> Lançamento</button>
              <button onClick={() => setModalObraAberto(true)} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/60 font-semibold text-sm rounded-xl transition-all shadow-sm"><Building2 size={18} /> Obras</button>
              <button onClick={() => exportarPdf(null)} className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/60 font-semibold text-sm rounded-xl transition-all shadow-sm"><FileText size={18} /> PDF Geral</button>
            </div>
          </div>

          <div className="mb-8">
            <div className="bg-[#0f172a] border border-slate-700 rounded-2xl p-5 md:w-1/3 shadow-xl mb-6"><label className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3 block">Filtro de Competência (Mês/Ano)</label><input type="month" value={mesFiltro} onChange={(e) => setMesFiltro(e.target.value)} className="w-full bg-slate-900 border-2 border-slate-600 hover:border-slate-500 text-slate-100 font-semibold text-lg p-3.5 rounded-xl focus:border-emerald-500 outline-none transition-colors [color-scheme:dark]" /></div>
            
            <div className="bg-[#0f172a]/80 border border-slate-800 rounded-2xl shadow-xl overflow-hidden mb-8">
              <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-900/50"><h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2"><ShieldCheck size={18} className="text-emerald-500" /> Controle de Folha e Assinaturas</h3></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[800px]">
                  <thead>
                    <tr className="bg-slate-900/80 border-b border-slate-800"><th className="p-4 text-slate-400 text-xs font-semibold uppercase tracking-wider">Colaborador</th><th className="p-4 text-slate-400 text-xs font-semibold uppercase tracking-wider text-center">Horas no Mês</th><th className="p-4 text-slate-400 text-xs font-semibold uppercase tracking-wider text-center">Status da Folha</th><th className="p-4 text-slate-400 text-xs font-semibold uppercase tracking-wider text-right">Ações</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/40">
                    {funcionarios.length === 0 ? ( <tr><td colSpan="4" className="p-8 text-center text-slate-500">Nenhum funcionário cadastrado no sistema ainda.</td></tr> ) : (
                      funcionarios.map(func => {
                        const resumo = resumoMensal.find(r => r.nome === func.nome);
                        const horas = resumo ? resumo.horasFormatadas : '0h 00m';
                        const folhaDB = folhasPagamento.find(f => f.funcionario_id === func.id);
                        
                        let badgeStatus = <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-800 text-slate-400 border border-slate-700/50"><Clock size={12} /> Não Fechada</span>;
                        if (folhaDB) {
                          if (folhaDB.status === 'pendente') badgeStatus = <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/20"><AlertTriangle size={12} /> Aguardando Assinatura</span>;
                          else if (folhaDB.status === 'assinado') badgeStatus = <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"><Fingerprint size={12} /> Assinado Digitalmente</span>;
                        }

                        return (
                          <tr key={func.id} className="hover:bg-slate-800/30 transition-colors">
                            <td className="p-4"><span className="font-bold text-slate-200 block">{func.nome}</span><span className={`text-[10px] font-mono mt-1 block ${func.cpf ? 'text-slate-400' : 'text-red-400 font-bold'}`}>{func.cpf ? `CPF: ${func.cpf}` : 'Sem CPF cadastrado no App'}</span></td>
                            <td className="p-4 text-blue-400 font-mono font-bold text-center text-lg">{horas}</td>
                            <td className="p-4 text-center">{badgeStatus}</td>
                            <td className="p-4 text-right">
                              
                              <div className="flex justify-end gap-2">
                                {!folhaDB && resumo && (
                                  <button onClick={() => fecharFolhaIndividual(func.id, func.nome)} title="Fechar Folha Individualmente" className="px-3 py-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 border border-amber-500/30 text-xs font-bold uppercase tracking-wider rounded-lg transition-colors flex items-center gap-2">
                                    <Lock size={14} /> Fechar
                                  </button>
                                )}

                                {resumo && (
                                  <button 
                                    onClick={() => setExtratoSelecionado({ ...resumo, folha: folhaDB })} 
                                    title={folhaDB?.status === 'assinado' ? "Ver Documento Completo (Folha + Laudo)" : "Ver Espelho Mensal"} 
                                    className={`px-3 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 shadow-sm ${folhaDB?.status === 'assinado' ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/20' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'}`}
                                  >
                                    <FileText size={14} /> {folhaDB?.status === 'assinado' ? 'Folha Oficial Assinada' : 'Ver Espelho Provisório'}
                                  </button>
                                )}
                              </div>

                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="bg-[#0f172a]/60 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-900/30"><h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">Espelho de Ponto Geral Diário</h3></div>
            
            <div className="flex flex-col sm:flex-row gap-4 p-5 border-b border-slate-800 bg-slate-900/50">
               <div className="flex-1">
                 <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5"><Search size={14}/> Buscar Colaborador</label>
                 
                 <select value={filtroNome} onChange={e => setFiltroNome(e.target.value)} className="w-full bg-[#020617] border border-slate-700 rounded-xl p-3 text-sm text-white focus:border-blue-500 outline-none transition-colors">
                   <option value="">Todos os Colaboradores</option>
                   {nomesComPontos.map(nome => (
                     <option key={nome} value={nome}>{nome}</option>
                   ))}
                 </select>
               </div>
               
               <div className="flex-1">
                 <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5"><Filter size={14}/> Filtrar por Data</label>
                 <div className="flex gap-2">
                   <input type="date" value={filtroData} onChange={e => setFiltroData(e.target.value)} className="w-full bg-[#020617] border border-slate-700 rounded-xl p-3 text-sm text-white [color-scheme:dark] focus:border-blue-500 outline-none transition-colors" />
                   
                   {filtroData && (
                     <button onClick={() => setFiltroData('')} className="bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-red-400 px-4 rounded-xl transition-colors flex items-center justify-center border border-slate-700" title="Limpar Filtro de Data">
                       <X size={20} />
                     </button>
                   )}
                 </div>
               </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[950px]">
                <thead>
                  <tr className="bg-slate-900/70 border-b border-slate-800">
                    <th className="p-5 text-slate-400 text-xs font-semibold uppercase tracking-wider w-24">Data</th>
                    <th className="p-5 text-slate-400 text-xs font-semibold uppercase tracking-wider">Obra / Local</th>
                    <th className="p-5 text-slate-400 text-xs font-semibold uppercase tracking-wider w-32">Entrada</th>
                    <th className="p-5 text-slate-400 text-xs font-semibold uppercase tracking-wider w-32">Intervalo</th>
                    <th className="p-5 text-slate-400 text-xs font-semibold uppercase tracking-wider w-32">Saída</th>
                    <th className="p-5 text-slate-400 text-xs font-semibold uppercase tracking-wider text-right w-32">Jornada Diária</th>
                    <th className="p-5 text-slate-400 text-xs font-semibold uppercase tracking-wider text-right w-16">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {resumoFiltrado.length === 0 ? (
                    <tr><td colSpan="7" className="p-8 text-center text-slate-500">Nenhum registro encontrado para este filtro.</td></tr>
                  ) : (
                    resumoFiltrado.map(func => (
                      <React.Fragment key={func.nome}>
                        
                        <tr className="bg-blue-900/20 border-y border-blue-900/30">
                          <td colSpan="7" className="px-5 py-3">
                            <div className="flex justify-between items-center">
                              <div className="flex items-center gap-2">
                                 <User size={16} className="text-blue-400" />
                                 <span className="font-bold text-blue-100 uppercase tracking-wider text-sm">{func.nome}</span>
                                 <span className="text-xs text-blue-400/70 ml-2">• {func.cargo}</span>
                              </div>
                              <div className="text-sm font-mono font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded border border-emerald-500/20">
                                 Total: {func.horasFormatadas}
                              </div>
                            </div>
                          </td>
                        </tr>
                        
                        {func.logs.map((linha, index) => (
                          <tr key={index} className="hover:bg-slate-800/50 transition-colors group">
                            <td className="p-5 text-slate-300 font-bold whitespace-nowrap">{linha.data}</td>
                            <td className="p-5">
                              {linha.isEspecial ? (
                                 <div className="text-xs text-amber-400 font-bold uppercase tracking-wider">{linha.isEspecial}</div>
                              ) : (
                                 <div className="text-xs text-blue-400 font-medium flex items-center gap-1.5"><Building2 size={12} /> {linha.entrada?.obra || linha.saida?.obra || 'Não especificada'}</div>
                              )}
                            </td>
                            
                            {linha.isEspecial ? (
                              <>
                                <td className="p-5 text-slate-600">-</td>
                                <td className="p-5 text-slate-600">-</td>
                                <td className="p-5 text-slate-600">-</td>
                                <td className="p-5 text-slate-600 text-right">-</td>
                              </>
                            ) : (
                              <>
                                <td className="p-5">{linha.entrada ? ( <div className="flex items-start gap-3">{linha.entrada.foto && <img src={linha.entrada.foto} loading="lazy" alt="Selfie" onClick={() => setFotoExpandida(linha.entrada.foto)} className="w-10 h-10 rounded-full object-cover border-2 border-slate-700 cursor-pointer shrink-0" />}<div className="flex flex-col gap-1.5"><span className="font-semibold text-emerald-400 text-base">{linha.entrada.hora}</span>{linha.entrada.gps && <BadgeLocalizacao gps={linha.entrada.gps} />}</div></div> ) : <span className="text-slate-700">-</span>}</td>
                                <td className="p-5 text-slate-400 text-xs whitespace-nowrap">{linha.saida ? (linha.intervaloLabel || 'Sem pausa') : '-'}</td>
                                <td className="p-5">{linha.saida ? ( <div className="flex items-start gap-3">{linha.saida.foto && <img src={linha.saida.foto} loading="lazy" alt="Selfie" onClick={() => setFotoExpandida(linha.saida.foto)} className="w-10 h-10 rounded-full object-cover border-2 border-slate-700 cursor-pointer shrink-0" />}<div className="flex flex-col gap-1.5"><span className="font-semibold text-slate-300 text-base">{linha.saida.hora}</span>{linha.saida.gps && <BadgeLocalizacao gps={linha.saida.gps} />}</div></div> ) : <span className="text-xs bg-amber-500/10 text-amber-400 px-2.5 py-1 rounded-full font-medium">Em andamento</span>}</td>
                                <td className="p-5 text-right">
                                  {linha.minutosTrabalhadosDia > 0 ? ( 
                                    <span className="inline-flex items-center gap-1 bg-slate-900 text-blue-400 px-3 py-1.5 rounded-lg text-sm font-mono font-bold border border-slate-800">
                                      {Math.floor(linha.minutosTrabalhadosDia / 60)}h {(linha.minutosTrabalhadosDia % 60).toString().padStart(2, '0')}m
                                    </span> 
                                  ) : <span className="text-slate-600">-</span>}
                                </td>
                              </>
                            )}
                            <td className="p-5 text-right">
                               <button onClick={() => abrirEdicaoPonto(linha)} title="Editar os horários deste dia" className="p-2.5 bg-blue-500/10 hover:bg-blue-500 text-blue-400 hover:text-white rounded-lg transition-colors opacity-50 group-hover:opacity-100">
                                  <Pencil size={16} />
                               </button>
                            </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="hidden print:block area-impressao font-sans text-black">
        
        {extratoSelecionado ? (
          <div className="extrato-compacto">
            
            <h1 className="pdf-title">DEMONSTRATIVO INDIVIDUAL DE JORNADA</h1>
            <p className="pdf-subtitle">Competência Fiscal: <strong>{mesFiltro.split('-')[1]}/{mesFiltro.split('-')[0]}</strong></p>
            <div className="pdf-section">1. Dados do Colaborador</div>
            <table className="pdf-table" style={{ marginTop: '5px', marginBottom: '20px' }}><thead><tr><th style={{ width: '50%' }}>Colaborador</th><th style={{ width: '50%' }}>Função / Cargo</th></tr></thead><tbody><tr><td style={{ fontWeight: 'bold', fontSize: '12px' }}>{extratoSelecionado.nome}</td><td style={{ fontWeight: 'bold', fontSize: '12px' }}>{extratoSelecionado.cargo}</td></tr></tbody></table>
            
            <div className="pdf-section">2. Espelho de Ponto Detalhado</div>
            <table className="pdf-table" style={{ marginTop: '5px' }}>
              <thead>
                <tr>
                  <th style={{ whiteSpace: 'nowrap' }}>Data</th>
                  <th>Obra Local</th>
                  <th>Entrada</th>
                  <th>Intervalo</th>
                  <th>Saída</th>
                  <th style={{ textAlign: 'right' }}>Total Diário</th>
                </tr>
              </thead>
              <tbody>
                {extratoSelecionado.logs.map((l, i) => ( 
                  <tr key={i}>
                    <td style={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>{l.data}</td>
                    {l.isEspecial ? (
                      <>
                        <td style={{ fontWeight: 'bold', color: '#475569' }}>{l.isEspecial}</td>
                        <td style={{ textAlign: 'center', color: '#94a3b8' }}>-</td>
                        <td style={{ textAlign: 'center', color: '#94a3b8' }}>-</td>
                        <td style={{ textAlign: 'center', color: '#94a3b8' }}>-</td>
                        <td style={{ textAlign: 'right', color: '#94a3b8' }}>-</td>
                      </>
                    ) : (
                      <>
                        <td>{l.entrada?.obra || l.saida?.obra || '-'}</td>
                        <td>{l.entrada ? l.entrada.hora : '-'}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{l.saida ? (l.intervaloLabel || 'Sem pausa') : '-'}</td>
                        <td>{l.saida ? l.saida.hora : '-'}</td>
                        <td style={{ textAlign: 'right', fontWeight: 'bold', fontFamily: 'monospace' }}>
                          {l.minutosTrabalhadosDia > 0 ? `${Math.floor(l.minutosTrabalhadosDia / 60)}h ${(l.minutosTrabalhadosDia % 60).toString().padStart(2, '0')}m` : '-'}
                        </td>
                      </>
                    )}
                  </tr> 
                ))}
              </tbody>
            </table>
            <div className="pdf-box"><span style={{ fontWeight: 'bold', textTransform: 'uppercase', fontSize: '11px' }}>Saldo Acumulado:</span><span style={{ fontSize: '14px', fontWeight: 'bold', fontFamily: 'monospace' }}>{extratoSelecionado.horasFormatadas}</span></div>
            
            {extratoSelecionado.folha?.status === 'assinado' && (
              <div className="laudo-pagina-2" style={{ pageBreakBefore: 'always', paddingTop: '10mm' }}>
                <div className="certificado-container">
                  <div className="certificado-header">
                    <h1 style={{ fontFamily: 'Montserrat, sans-serif', fontSize: '24px', fontWeight: '900', borderBottom: '2px solid black', paddingBottom: '10px', marginBottom: '10px' }}>CERTIFICADO DE ASSINATURA ELETRÔNICA</h1>
                    <p style={{ fontSize: '12px', fontWeight: 'bold' }}>Documento de validade jurídica amparado pela Medida Provisória nº 2.200-2/2001 e Lei 14.063/2020.</p>
                  </div>
                  <div className="certificado-body">
                    <p>O presente documento certifica, para todos os fins de direito e comprovação junto a Justiça do Trabalho, que o colaborador abaixo identificado validou, conferiu e <strong>ASSINOU ELETRONICAMENTE</strong> o espelho de controle de jornada (Folha de Ponto) referente à competência descrita.</p>
                    <div style={{ marginTop: '30px', padding: '20px', border: '1px solid #ccc', background: '#f9f9f9' }}>
                      <p><strong>COLABORADOR:</strong> {extratoSelecionado.nome}</p>
                      <p><strong>CPF DO ASSINANTE:</strong> {extratoSelecionado.folha.perfis?.cpf || extratoSelecionado.cpf || 'Não registrado'}</p>
                      <p><strong>COMPETÊNCIA DA FOLHA:</strong> {extratoSelecionado.folha.mes_ano}</p>
                      <hr style={{ margin: '15px 0' }}/>
                      <p><strong>DATA E HORA DO ACEITE:</strong> {new Date(extratoSelecionado.folha.data_assinatura).toLocaleString('pt-BR')}</p>
                      <p><strong>RASTREAMENTO DE REDE (IP):</strong> {extratoSelecionado.folha.ip_assinatura}</p>
                      <p><strong>COORDENADA GEOGRÁFICA (GPS):</strong> {extratoSelecionado.folha.gps_assinatura}</p>
                    </div>
                  </div>
                  <div style={{ marginTop: '40px' }}><p style={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '5px' }}>Chave Criptográfica de Imutabilidade (Hash SHA-256):</p><div className="certificado-hash">{extratoSelecionado.folha.hash_auditoria}</div></div>
                </div>
              </div>
            )}
          </div>

        ) : (
          <div>
            <h1 className="pdf-title">RELATÓRIO GERENCIAL DE FECHAMENTO</h1>
            <p className="pdf-subtitle">Apuração do Sistema: <strong>{dataMinimaLog}</strong> até <strong>{dataMaximaLog}</strong></p>
            
            <table className="pdf-table" style={{ marginTop: '5px' }}>
              <thead>
                <tr>
                  <th style={{ whiteSpace: 'nowrap', width: '15%' }}>Data</th>
                  <th style={{ width: '35%' }}>Obra Local</th>
                  <th style={{ width: '10%' }}>Entrada</th>
                  <th style={{ width: '20%' }}>Intervalo</th>
                  <th style={{ width: '10%' }}>Saída</th>
                  <th style={{ textAlign: 'right', width: '10%' }}>Total Dia</th>
                </tr>
              </thead>
              <tbody>
                {resumoFiltrado.map((func) => (
                  <React.Fragment key={func.nome}>
                    
                    <tr>
                      <td colSpan="6" style={{ backgroundColor: '#e2e8f0', color: '#0f172a', fontWeight: 'bold', fontSize: '11px', paddingTop: '8px', paddingBottom: '8px', borderBottom: '1px solid #cbd5e1' }}>
                        👤 {func.nome.toUpperCase()} &nbsp;|&nbsp; {func.cargo.toUpperCase()} <span style={{ float: 'right', color: '#059669' }}>TOTAL ACUMULADO: {func.horasFormatadas}</span>
                      </td>
                    </tr>

                    {func.logs.map((linha, index) => (
                      <tr key={index}>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 'bold' }}>{linha.data}</td>
                        <td>
                          {linha.isEspecial ? (
                             <div style={{ fontSize: '10px', color: '#d97706', fontWeight: 'bold', textTransform: 'uppercase' }}>{linha.isEspecial}</div>
                          ) : (
                             <div style={{ fontSize: '10px', color: '#475569' }}>{linha.entrada?.obra || linha.saida?.obra || '-'}</div>
                          )}
                        </td>
                        
                        {linha.isEspecial ? (
                          <>
                            <td style={{ textAlign: 'center', color: '#94a3b8' }}>-</td>
                            <td style={{ textAlign: 'center', color: '#94a3b8' }}>-</td>
                            <td style={{ textAlign: 'center', color: '#94a3b8' }}>-</td>
                            <td style={{ textAlign: 'right', color: '#94a3b8' }}>-</td>
                          </>
                        ) : (
                          <>
                            <td>{linha.entrada ? linha.entrada.hora : '-'}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{linha.saida ? (linha.intervaloLabel || 'Sem pausa') : '-'}</td>
                            <td>{linha.saida ? linha.saida.hora : (linha.minutosTrabalhadosDia === 0 ? 'Em andamento' : '-')}</td>
                            <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 'bold' }}>
                              {linha.minutosTrabalhadosDia > 0 ? `${Math.floor(linha.minutosTrabalhadosDia / 60)}h ${(linha.minutosTrabalhadosDia % 60).toString().padStart(2, '0')}m` : '-'}
                            </td>
                          </>
                        )}
                      </tr> 
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
