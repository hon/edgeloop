import { registerIndicator } from './registry'
import { smaIndicator } from './ta/sma'
import { emaIndicator } from './ta/ema'
import { rsiIndicator } from './ta/rsi'
import { macdIndicator } from './ta/macd'
import { bollingerIndicator } from './ta/bollinger'
import { atrIndicator } from './ta/atr'
import { volumeIndicator } from './ta/volume'

export function registerBuiltinIndicators(): void {
  registerIndicator(smaIndicator)
  registerIndicator(emaIndicator)
  registerIndicator(rsiIndicator)
  registerIndicator(macdIndicator)
  registerIndicator(bollingerIndicator)
  registerIndicator(atrIndicator)
  registerIndicator(volumeIndicator)
}
