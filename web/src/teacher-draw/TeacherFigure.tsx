import { SubagentSteerCard } from './steer-card'
import { FigureScope } from './use-image-snapshot'

export function TeacherFigure({item,chatId,call}) {
  if (item.figure?.kind !== 'visual') return null
  const message={id:item.id,parts:[{type:'data-subagent-artifact',data:item.figure}]}
  return <FigureScope.Provider key={chatId+':'+item.id} value={{chatId,call,photo:item.figure.result?.image}}>
    <SubagentSteerCard message={message}/>
  </FigureScope.Provider>
}
