/**
 * Alle Icons der Website an einer Stelle, unter einem festen Namen. Die Seiten kennen nur den
 * Namen (Icon.astro, IconItem.astro), nie die Datei.
 *
 * Die Icons sind Platzhalter (Phosphor, duotone, MIT). Library tauschen: die Dateien in
 * src/assets/icons durch neue mit gleichem Namen ersetzen oder hier auf andere Dateien zeigen.
 * Regeln für neue Dateien: quadratische viewBox, Farbe über currentColor (nie fest schwarz),
 * damit Ton und Hover von außen greifen.
 */
import magnifyingGlass from '../../assets/icons/magnifying-glass.svg';
import checkPlain from '../../assets/icons/check-plain.svg';
import appWindow from '../../assets/icons/app-window.svg';
import arrowRight from '../../assets/icons/arrow-right.svg';
import arrowUpRight from '../../assets/icons/arrow-up-right.svg';
import briefcase from '../../assets/icons/briefcase.svg';
import buildingOffice from '../../assets/icons/building-office.svg';
import code from '../../assets/icons/code.svg';
import copy from '../../assets/icons/copy.svg';
import download from '../../assets/icons/download.svg';
import exportIcon from '../../assets/icons/export.svg';
import fingerprint from '../../assets/icons/fingerprint.svg';
import folderOpen from '../../assets/icons/folder-open.svg';
import globe from '../../assets/icons/globe.svg';
import graduationCap from '../../assets/icons/graduation-cap.svg';
import hardDrives from '../../assets/icons/hard-drives.svg';
import infinity from '../../assets/icons/infinity.svg';
import mailbox from '../../assets/icons/mailbox.svg';
import plus from '../../assets/icons/plus.svg';
import scales from '../../assets/icons/scales.svg';
import shieldCheck from '../../assets/icons/shield-check.svg';
import signpost from '../../assets/icons/signpost.svg';
import treeStructure from '../../assets/icons/tree-structure.svg';
import userCircle from '../../assets/icons/user-circle.svg';
import usersThree from '../../assets/icons/users-three.svg';

export const icons = {
	'check-plain': checkPlain,
	'magnifying-glass': magnifyingGlass,
	'app-window': appWindow,
	'arrow-right': arrowRight,
	'arrow-up-right': arrowUpRight,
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
