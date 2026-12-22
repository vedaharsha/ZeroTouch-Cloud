
import test from 'node:test'
import assert from 'node:assert/strict'
import {duration,inventory} from './server.mjs'

test('Time range',()=>{
  assert.equal(duration(60),60)
})

test('Invalid range',()=>{
  assert.equal(duration(-1),15)
})

test('Filter private state',()=>{

  assert.deepEqual(

    inventory({
      resources:[
        {mode:'data'},
        {
          mode:'managed',
          type:'aws_vpc',
          name:'main',
          instances:[
            {
              attributes:{
                secret:'hidden'
              }
            }
          ]
        }
      ]
    }),

    [['aws_vpc','main','']]

  )
})
