import Manage from './features/manage/view'
import Flash from './features/flash/view'
import Stats from './features/stats/view'
import Activity from './features/activity/view'
import { featureTitles } from './routes'
import { call } from './session'
import { MobilePage } from './settings'

const views = {
  manage: Manage,
  flash: Flash,
  heatmap: Stats,
  timer: Stats,
  usage: Stats,
  agents: Activity,
  folders: Activity
}

export function FeaturePage({page,go,back}) {
  const View = views[page]
  return <MobilePage title={featureTitles[page]} back={back}>
    <View {...{call,go,back,page}}/>
  </MobilePage>
}
