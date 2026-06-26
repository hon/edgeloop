import type { FastifyInstance } from 'fastify'
import type { PgDataStore } from '@hon/edgeloop/market-data'
import type { Interval, Candle } from '@hon/edgeloop-types'
import {
  computeZigzagAtr, zigzag, buildStructure, detectState,
  type Swing, type StructurePoint, type MarketState,
} from '../rules/builtin/market-structure'
import { registerBuiltinIndicators } from '../indicators'
import { registerBuiltinRules } from '../rules'
import { registerCryptoRules } from '../rules/custom/crypto'

let initd = false
function ensureInit(): void { if (initd) return; try { registerBuiltinIndicators() } catch {}; try { registerBuiltinRules() } catch {}; try { registerCryptoRules() } catch {}; initd = true }

function ts(ms: number) { return new Date(ms).toISOString().replace('T',' ').slice(0,16) }
function ct(c: Candle[], i: number, f: number, t: number) { return f + ((t-f)/(Math.max(c.length-1,1)))*i }
function emaCalc(candles: Candle[], p: number): number|null {
  if (candles.length<p) return null; let e=candles.slice(0,p).reduce((s,c)=>s+c.close,0)/p; const k=2/(p+1)
  for (let i=p;i<candles.length;i++) e=candles[i].close*k+e*(1-k); return +e.toFixed(2)
}

export async function registerDebugRoutes(app: FastifyInstance, store: PgDataStore) {
  app.post('/api/debug/market-structure', async (req) => {
    ensureInit()
    const { symbol, interval, from, to, params } = req.body as any
    if (!symbol||!interval||!from||!to) return { error: '缺少参数' }

    const p = params ?? {}
    const period=(p.period as number)??14
    const swingMode=((p.swingMode as string)??'atr') as 'atr'|'percent'
    const swingThreshold=(p.swingThreshold as number)??(p.baseAtrMult as number)??(swingMode==='percent'?5:1.5)
    const minSwingSpan=(p.minSwingSpan as number)??3
    const minPoints=(p.minPoints as number)??4
    const emaPeriod=(p.emaPeriod as number)??0

    const events = await store.query({ symbol, interval: interval as Interval, from, to })
    const candles = events.map(e => e.payload as Candle)
    if (candles.length < period+minPoints)
      return { error: `数据不足: ${candles.length} candles, 需 ${period+minPoints}`, candleCount:candles.length }

    const atrMap=computeZigzagAtr(candles,period)
    const swings=zigzag(candles,atrMap,swingMode,swingThreshold,minSwingSpan)
    const structure=buildStructure(swings)
    const rawState=detectState(structure,minPoints)
    let ema20:number|null=null,emaState:MarketState=rawState
    if (emaPeriod>0&&rawState!=='range') { const ema=emaCalc(candles,emaPeriod); if (ema!==null) { ema20=ema; const c=candles[candles.length-1].close; if (rawState==='uptrend'&&c<=ema20)emaState='range'; if (rawState==='downtrend'&&c>=ema20)emaState='range' } }

    const recent=structure.slice(-Math.min(10,structure.length)); let bullish=0,bearish=0
    for (const p of recent) { if (p.type==='HH'||p.type==='HL')bullish++; if (p.type==='LH'||p.type==='LL')bearish++ }
    const total=bullish+bearish,conf=total>0?Math.abs(bullish-bearish)/total:0,value=emaState==='uptrend'?conf:emaState==='downtrend'?-conf:0
    const lbl:Record<string,string>={uptrend:'上升趋势',downtrend:'下降趋势',range:'震荡区间'}

    return {symbol,interval,timeRange:`${ts(from)} ~ ${ts(to)}`,candleCount:candles.length,
      params:{period,swingMode,swingThreshold,minSwingSpan,minPoints,emaPeriod},
      swings:swings.map((s:Swing)=>({date:ts(ct(candles,s.index,from,to)),type:s.type,price:s.price})),
      structurePoints:structure.map((sp:StructurePoint)=>({date:ts(ct(candles,sp.index,from,to)),type:sp.type,label:{HH:'更高高点',HL:'更高低点',LH:'更低高点',LL:'更低低点'}[sp.type],price:sp.price,c:candles[sp.index]?{o:candles[sp.index].open,h:candles[sp.index].high,l:candles[sp.index].low,c:candles[sp.index].close}:null})),
      detection:{rawState:lbl[rawState],emaState:lbl[emaState],recentPoints:Math.min(10,structure.length),bullish,bearish,diff:bullish-bearish,ema20,lastClose:candles[candles.length-1]?.close,emaCheck:emaState!==rawState?'降级':'通过'},
      result:{value:+value.toFixed(3),confidence:+conf.toFixed(3),factorId:'market-structure',toSignalThreshold:value>0?0.5:-0.5,toSignalVerdict:(value>=0.5||value<=-0.5)?'MATCH':'FILTERED',signal:value>=.5?1:value<=-.5?-1:0},
      lastCandles:candles.slice(-10).map((c,i)=>({idx:candles.length-10+i,date:ts(ct(candles,candles.length-10+i,from,to)),o:c.open,h:c.high,l:c.low,c:c.close}))}
  })
}
