/**
 * Catalog listings whose first photo shows one piece, a remote or a fabric
 * swatch while a later photo shows the whole set. Chosen by looking at every
 * photo, December 2026. Key: file name of the photo saved first. Value: file
 * name of the photo showing the whole set.
 *
 * Nothing is changed in the database, so removing an entry undoes it. Entries
 * go by the first photo, so once a listing is given a different first photo in
 * the admin, the admin's choice is what shoppers see.
 *
 * @type {Record<string, string>}
 */
export const WHOLE_SET_PHOTO = {
	'B023-D-M.jpg': 'B023.jpg',
	'B023-N.jpg': 'B023.jpg',
	'B024-N.jpg': 'B024.jpg',
	'B025-N.jpg': 'B025.jpg',
	'B026-N.jpg': 'B026.jpg',
	'B027-N.jpg': 'B027.jpg',
	'B029-N.jpg': 'B029.jpg',
	'B033-D___M.jpg': 'B033.jpg',
	'B033-N.jpg': 'B033.jpg',
	'B045-C.jpg': 'B045.jpg',
	'B048-D___M.jpg': 'B048.jpg',
	'B048-N.jpg': 'B048.jpg',
	'B054-D_TOP.jpg': 'B054.jpg',
	'B054-N.jpg': 'B054.jpg',
	'B060-C.jpg': 'B060.jpg',
	'B062-C.jpg': 'B062.jpg',
	'B067-D_Top.jpg': 'B067.jpg',
	'B067-N_Open.jpg': 'B067.jpg',
	'B070-C.jpg': 'B070.jpg',
	'B070-Q.jpg': 'B070.jpg',
	'B071-N.jpg': 'B071.jpg',
	'B071-Q.jpg': 'B071.jpg',
	'B072-N.jpg': 'B072.jpg',
	'B076-D__M.jpg': 'B076.jpg',
	'B076-N-New.jpg': 'B076.jpg',
	'B078-N.jpg': 'B078.jpg',
	'B080-C.jpg': 'B080.jpg',
	'B086-C.jpg': 'B086.jpg',
	'B086-Q.jpg': 'B086.jpg',
	'B090-D__M.jpg': 'B090.jpg',
	'B091-D___M.jpg': 'B091.jpg',
	'B092-C.jpg': 'B092.jpg',
	'B093-N.jpg': 'B093.jpg',
	'B095-N.jpg': 'B095.jpg',
	'B112-D_Top.jpg': 'B112.jpg',
	'B119-D___M.jpg': 'B119.jpg',
	'B119-N.jpg': 'B119.jpg',
	'B120-N.jpg': 'B120.jpg',
	'B121-D__M.jpg': 'B121.jpg',
	'B121-N.jpg': 'B121.jpg',
	'B205-N.jpg': 'B205.jpg',
	'B223-D___M.jpg': 'B223.jpg',
	'U100-S.jpg': 'U100.jpg',
	'U101-S.jpg': 'U101.jpg',
	'U104-L.jpg': 'U104.jpg',
	'U104-R.jpg': 'U104.jpg',
	'U105-1.jpg': 'U105.jpg',
	'U105-R.jpg': 'U105.jpg',
	'U106-S.jpg': 'U106.jpg',
	'U108-L.jpg': 'U108.jpg',
	'U108-R.jpg': 'U108.jpg',
	'U112-S.jpg': 'U112.jpg',
	'U113-S.jpg': 'U113.jpg',
	'U126-S.jpg': 'U126.jpg',
	'U13_Leather.jpg': 'U13.jpg',
	'U14_Fabric.jpg': 'U14.jpg',
	'U15_Fabric.jpg': 'U15.jpg',
	'U17_Leather.jpg': 'U17.jpg',
	'U25_Arm_Storage.jpg': 'U25.jpg',
	'U56_Remote_Control.jpg': 'U56.jpg',
	'U60_Console_2.jpg': 'U60.jpg',
	'U66-L.jpg': 'U66.jpg',
	'U66-R.jpg': 'U66.jpg',
	'U70-S.jpg': 'U70.jpg',
	'U71-S.jpg': 'U71.jpg',
	'U72-L.jpg': 'U72.jpg',
	'U72-R.jpg': 'U72.jpg',
	'U77-L.jpg': 'U77.jpg',
	'U77-R.jpg': 'U77.jpg',
	'U78-L.jpg': 'U78.jpg',
	'U78-R.jpg': 'U78.jpg',
	'U92-L.jpg': 'U92.jpg',
	'U92-R.jpg': 'U92.jpg',
	'U93-L.jpg': 'U93.jpg',
	'U93-R.jpg': 'U93.jpg',
	'U94-L.jpg': 'U94.jpg',
	'U94-R.jpg': 'U94.jpg'
};

/** Supplier files that only say "The picture is missing". Never shown. */
export const MISSING_PHOTOS = ['U14_Headrest.jpg', 'U93-Speaker_Controller.jpg'];
