import {describe,it,expect} from 'vitest';
import {photoFrameSize} from './photos';
describe('evidence camera frame dimensions',()=>{
 it('keeps aspect ratio in portrait and landscape',()=>{expect(photoFrameSize(4000,3000)).toEqual([1600,1200]);expect(photoFrameSize(3000,4000)).toEqual([1200,1600]);});
 it('does not enlarge smaller frames',()=>{expect(photoFrameSize(640,480)).toEqual([640,480]);});
 it('rejects missing or invalid video dimensions',()=>{for(const n of [0,-1,NaN,Infinity])expect(()=>photoFrameSize(n,480)).toThrow('Image frame unavailable');});
});
