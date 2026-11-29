import { expect, it } from 'vitest'
import { parseRequest, safetyMessage } from '../app/src/services/ai/protocol'
import { createBartender } from './bartender'

const base = {
  schemaVersion:'1.0', language:'zh', consent:true,
  requestId:'memory-fixture', turns:[{role:'user',text:'我想起一盏旧路灯。'}],
}
const memory = {taste:{sweetness:-1},habit:'总带自己的杯子', history:{schemaVersion:'1.0',category:'zero-proof',lead:'rain'}}
it('accepts only the bounded, consented memory extension of the bartender request', () => {
  expect(parseRequest({...base,schemaVersion:'1.1',memory}).memory).toEqual(memory)
  expect(parseRequest(base)).not.toHaveProperty('memory')
  for (const change of [{memory}, {schemaVersion:'1.1'}, {schemaVersion:'1.1',consent:false,memory},
    ...[{...memory, userId:'other'}, {history:{...memory.history,narrative:'full text'}},
      {taste:{sweetness:2}}, {story:'a'.repeat(181)}, {habit:'a'.repeat(121)}]
      .map(memory => ({schemaVersion:'1.1',memory}))]) {
    expect(() => parseRequest({...base,...change})).toThrow()
  }
})
it('sends only the memory supplied for each individual request to the provider', async () => {
  const providerBodies: string[] = []
  const service = createBartender({DASHSCOPE_API_KEY:'test-only'}, {fetchUpstream:async (_url, init) => {
    providerBodies.push(String(init?.body))
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(safetyMessage('zh'))}}]})
  }})
  for (const extension of [{schemaVersion:'1.1', memory}, {}]) {
    const response = await service.handle(new Request('http://localhost/api/bartender', {
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...base,...extension,requestId:crypto.randomUUID()}),
    }))
    expect(response.status).toBe(200)
  }
  expect(providerBodies[0]).toContain(memory.habit)
  expect(providerBodies[1]).not.toContain(memory.habit)
})
