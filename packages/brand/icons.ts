/**
 * Alle Icons der Website an einer Stelle, unter einem festen Namen. Die Seiten kennen nur den
 * Namen (Icon.astro, IconItem.astro), nie die Datei.
 *
 * Die Icons sind Platzhalter (Phosphor, duotone, MIT). Library tauschen: die Dateien in
 * packages/brand/icons durch neue mit gleichem Namen ersetzen oder hier auf andere Dateien zeigen.
 * Regeln für neue Dateien: quadratische viewBox, Farbe über currentColor (nie fest schwarz),
 * damit Ton und Hover von außen greifen.
 */
import magnifyingGlass from './icons/magnifying-glass.svg';
import checkPlain from './icons/check-plain.svg';
import appWindow from './icons/app-window.svg';
import arrowRight from './icons/arrow-right.svg';
import arrowUpRight from './icons/arrow-up-right.svg';
import arrowsClockwise from './icons/arrows-clockwise.svg';
import bell from './icons/bell.svg';
import bookOpen from './icons/book-open.svg';
import database from './icons/database.svg';
import microphone from './icons/microphone.svg';
import phone from './icons/phone.svg';
import plugs from './icons/plugs.svg';
import sparkle from './icons/sparkle.svg';
import briefcase from './icons/briefcase.svg';
import buildingOffice from './icons/building-office.svg';
import code from './icons/code.svg';
import copy from './icons/copy.svg';
import download from './icons/download.svg';
import exportIcon from './icons/export.svg';
import fingerprint from './icons/fingerprint.svg';
import folderOpen from './icons/folder-open.svg';
import globe from './icons/globe.svg';
import graduationCap from './icons/graduation-cap.svg';
import hardDrives from './icons/hard-drives.svg';
import infinity from './icons/infinity.svg';
import mailbox from './icons/mailbox.svg';
import plus from './icons/plus.svg';
import scales from './icons/scales.svg';
import shieldCheck from './icons/shield-check.svg';
import signpost from './icons/signpost.svg';
import treeStructure from './icons/tree-structure.svg';
import userCircle from './icons/user-circle.svg';
import usersThree from './icons/users-three.svg';

export const icons = {
	'check-plain': checkPlain,
	'magnifying-glass': magnifyingGlass,
	'app-window': appWindow,
	'arrow-right': arrowRight,
	'arrow-up-right': arrowUpRight,
	'arrows-clockwise': arrowsClockwise,
	bell,
	'book-open': bookOpen,
	database,
	microphone,
	phone,
	plugs,
	sparkle,
	briefcase,
	'building-office': buildingOffice,
	code,
	copy,
	download,
	export: exportIcon,
	fingerprint,
	'folder-open': folderOpen,
	globe,
	'graduation-cap': graduationCap,
	'hard-drives': hardDrives,
	infinity,
	mailbox,
	plus,
	scales,
	'shield-check': shieldCheck,
	signpost,
	'tree-structure': treeStructure,
	'user-circle': userCircle,
	'users-three': usersThree,
};

export type IconName = keyof typeof icons;

/** Adresse der Datei, wo ein Icon als Bild oder CSS-Maske gebraucht wird (HeroWords). */
export const iconSrc = (name: IconName): string => icons[name].src;

/** Akzentfarben der Marke (tokens.css). Sparsam: höchstens eine Liste je Kapitel in Farbe. */
export type IconTone = 'green' | 'blue' | 'yellow' | 'red';
