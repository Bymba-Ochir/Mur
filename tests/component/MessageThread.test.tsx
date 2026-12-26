import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Message } from '../../lib/types';
const mocks=vi.hoisted(()=>({user:{id:'one'} as {id:string}|null,t:(key:string)=>key,send:vi.fn(),messages:vi.fn(),live:{insert:(()=>{}) as (message:Message)=>void,ready:()=>{}}}));
vi.mock('../../lib/useAuth',()=>({useAuth:()=>({user:mocks.user,loading:false})}));
vi.mock('../../lib/i18n',()=>({useLanguage:()=>({lang:'en',t:mocks.t})}));
vi.mock('../../lib/chatService',()=>({fetchConversationById:async(id:string)=>({id,petId:'pet',initiatorId:'one',ownerId:'two',initiatorName:'One',ownerName:'Two',createdAt:'2026-09-01'}),fetchMessages:mocks.messages,sendMessage:mocks.send,subscribeToMessages:(_id:string,insert:(message:Message)=>void,ready:()=>void)=>{mocks.live={insert,ready};return()=>{};},otherParticipant:()=> 'Other',markConversationRead:async()=>{}}));
import MessageThreadClient from '../../app/messages/[id]/MessageThreadClient';
const message=(content:string):Message=>({id:content,conversationId:'a',senderId:'one',content,readAt:null,createdAt:'2026-09-01T00:00:00Z'});
beforeEach(()=>{mocks.user={id:'one'};mocks.messages.mockReset().mockResolvedValue({messages:[],hasMore:false});mocks.send.mockReset();Element.prototype.scrollIntoView=vi.fn();});
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();});
describe('open thread without live delivery',()=>{
 const open=async()=>{
  vi.useFakeTimers();
  render(<MessageThreadClient id="a"/>);
  await act(async()=>{await vi.advanceTimersByTimeAsync(0);});
  expect(screen.getByRole('textbox')).toBeTruthy();
  mocks.messages.mockClear();
 };
 const wait=(ms:number)=>act(async()=>{await vi.advanceTimersByTimeAsync(ms);});
 it('shows a message that live delivery lost',async()=>{
  await open();
  mocks.messages.mockResolvedValue({messages:[{...message('Missed'),senderId:'two'}],hasMore:false});
  await wait(15_000);
  expect(screen.getAllByText('Missed',{selector:'p'})).toHaveLength(1);
  await wait(15_000);
  expect(screen.getAllByText('Missed',{selector:'p'})).toHaveLength(1);
 });
 it('keeps asking after a failure, one request at a time',async()=>{
  await open();
  mocks.messages.mockRejectedValueOnce(new Error('offline'));
  await wait(15_000);
  let finish!:(value:unknown)=>void;
  mocks.messages.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  await wait(60_000);
  expect(mocks.messages).toHaveBeenCalledTimes(2);
  await act(async()=>finish({messages:[],hasMore:false}));
  await wait(15_000);
  expect(mocks.messages).toHaveBeenCalledTimes(3);
 });
 it('stays quiet in a hidden tab and after leaving',async()=>{
  await open();
  const visible=vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');
  await wait(60_000);
  expect(mocks.messages).not.toHaveBeenCalled();
  visible.mockReturnValue('visible');
  cleanup();
  await wait(60_000);
  expect(mocks.messages).not.toHaveBeenCalled();
 });
});
describe('message thread isolation',()=>{
 it('clears the old draft when changing conversations',async()=>{
  const {rerender}=render(<MessageThreadClient id="a"/>);
  fireEvent.change(await screen.findByRole('textbox'),{target:{value:'Old draft'}});
  rerender(<MessageThreadClient id="b"/>);
  expect(await screen.findByRole('textbox')).toHaveValue('');
 });
 it('ignores a pending send response after changing conversations',async()=>{
  let resolve!:(value:Message)=>void;
  mocks.send.mockImplementation(()=>new Promise(r=>{resolve=r;}));
  const {rerender}=render(<MessageThreadClient id="a"/>);
  fireEvent.change(await screen.findByRole('textbox'),{target:{value:'Old send'}});
  fireEvent.click(screen.getByRole('button',{name:'chat_submit'}));
  rerender(<MessageThreadClient id="b"/>);
  await screen.findByRole('textbox');
  await act(async()=>resolve(message('Old send')));
  expect(screen.queryByText('Old send')).toBeNull();
 });
 it('restores a failed draft and retries it successfully',async()=>{
  mocks.send.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(message('Retry me'));
  render(<MessageThreadClient id="a"/>);
  fireEvent.change(await screen.findByRole('textbox'),{target:{value:'Retry me'}});
  fireEvent.click(screen.getByRole('button',{name:'chat_submit'}));
  await screen.findByRole('alert');
  expect(screen.getByRole('textbox')).toHaveValue('Retry me');
  fireEvent.click(screen.getByRole('button',{name:'thread_retry_send'}));
  await screen.findByText('Retry me',{selector:'p'});
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(mocks.send).toHaveBeenCalledTimes(2);
  expect(mocks.send.mock.calls[0][2]).toBeTruthy();
  expect(mocks.send.mock.calls[1][2]).toBe(mocks.send.mock.calls[0][2]);
 });
 it('uses a new message ID when the failed text is edited',async()=>{
  mocks.send.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(message('Second'));
  render(<MessageThreadClient id="a"/>);
  fireEvent.change(await screen.findByRole('textbox'),{target:{value:'First'}});
  fireEvent.click(screen.getByRole('button',{name:'chat_submit'}));
  await screen.findByRole('alert');
  fireEvent.change(screen.getByRole('textbox'),{target:{value:'Second'}});
  fireEvent.click(screen.getByRole('button',{name:'chat_submit'}));
  await screen.findByText('Second',{selector:'p'});
  expect(mocks.send.mock.calls[1][2]).not.toBe(mocks.send.mock.calls[0][2]);
 });
 it('clears the failed state when the stored message arrives live',async()=>{
  mocks.send.mockRejectedValueOnce(new Error('offline'));
  render(<MessageThreadClient id="a"/>);
  fireEvent.change(await screen.findByRole('textbox'),{target:{value:'Stored'}});
  fireEvent.click(screen.getByRole('button',{name:'chat_submit'}));
  await screen.findByRole('alert');
  act(()=>mocks.live.insert({...message('Stored'),id:mocks.send.mock.calls[0][2]}));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(screen.getAllByText('Stored',{selector:'p'})).toHaveLength(1);
 });
 it('fills a gap of several pages in order, even after a newer live message',async()=>{
  const at=(content:string,second:number)=>({...message(content),senderId:'two',createdAt:`2026-09-01T00:00:0${second}Z`});
  mocks.messages.mockResolvedValueOnce({messages:[at('m1',1)],hasMore:false});
  render(<MessageThreadClient id="a"/>);
  await screen.findByText('m1');
  mocks.messages.mockResolvedValueOnce({messages:[at('m4',4),at('m5',5)],hasMore:true}).mockResolvedValueOnce({messages:[at('m2',2),at('m3',3)],hasMore:true}).mockResolvedValueOnce({messages:[at('m1',1)],hasMore:false});
  act(()=>mocks.live.insert(at('m5',5)));
  await act(async()=>mocks.live.ready());
  await screen.findByText('m2');
  expect(screen.getAllByText(/^m\d$/).map(node=>node.textContent)).toEqual(['m1','m2','m3','m4','m5']);
 });
 it('removes messages immediately when the account changes',async()=>{
  mocks.messages.mockResolvedValueOnce({messages:[message('Private message')],hasMore:false});
  const {rerender}=render(<MessageThreadClient id="a"/>);
  await screen.findByText('Private message');
  mocks.user={id:'three'};rerender(<MessageThreadClient id="a"/>);
  expect(screen.queryByText('Private message')).toBeNull();
  await screen.findByRole('textbox');
 });
});
