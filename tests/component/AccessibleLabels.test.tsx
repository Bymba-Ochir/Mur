import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LanguageProvider } from '../../lib/i18n';
import ThemeToggle from '../../components/ThemeToggle';
import PawTrail from '../../components/PawTrail';
const device=(dark:boolean)=>vi.stubGlobal('matchMedia',()=>({matches:dark,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
beforeEach(()=>{localStorage.clear();device(false);});
afterEach(()=>vi.unstubAllGlobals());
it('follows a dark device until another theme is chosen',()=>{
 device(true);localStorage.setItem('mur-lang','en');
 render(<LanguageProvider><ThemeToggle/></LanguageProvider>);
 expect(document.documentElement).toHaveAttribute('data-theme','dark');
 fireEvent.click(screen.getByRole('button',{name:'Switch to light mode'}));
 expect(localStorage.getItem('mur-theme')).toBe('light');
 fireEvent.click(screen.getByRole('button',{name:'Switch to dark mode'}));
 expect(localStorage.getItem('mur-theme')).toBeNull();
 expect(document.documentElement).toHaveAttribute('data-theme','dark');
});
it('announces theme action in English and updates after switching',()=>{
 localStorage.setItem('mur-lang','en');localStorage.setItem('mur-theme','light');
 render(<LanguageProvider><ThemeToggle/></LanguageProvider>);
 fireEvent.click(screen.getByRole('button',{name:'Switch to dark mode'}));
 expect(screen.getByRole('button',{name:'Switch to light mode'})).toBeInTheDocument();
 expect(document.documentElement).toHaveAttribute('data-theme','dark');
});
it('uses a translated step label and preserves explicit labels',()=>{
 localStorage.setItem('mur-lang','en');
 const {rerender}=render(<LanguageProvider><PawTrail labels={['One','Two']} current={0}/></LanguageProvider>);
 expect(screen.getByRole('list',{name:'Steps'})).toBeInTheDocument();
 rerender(<LanguageProvider><PawTrail labels={['One','Two']} current={0} ariaLabel="Report steps"/></LanguageProvider>);
 expect(screen.getByRole('list',{name:'Report steps'})).toBeInTheDocument();
});
