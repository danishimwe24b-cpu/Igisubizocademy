import { authorizeDriveAccount, getDriveAccessToken } from '../firebase';

const FOLDER_NAME = 'Igisubizo Academy Learning Materials';

export interface DriveUploadResult {
  fileId: string;
  fileName: string;
  webViewLink: string;
  fileSizeLabel: string;
  accountEmail: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

async function ensureFolderId(accessToken: string): Promise<string> {
  const q = encodeURIComponent(
    `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!searchRes.ok) {
    throw new Error('Could not check Google Drive folder.');
  }
  const searchData = (await searchRes.json()) as {
    files?: Array<{ id: string; name: string }>;
  };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) {
    throw new Error('Could not create Google Drive folder.');
  }
  const folder = (await createRes.json()) as { id: string };
  return folder.id;
}

export async function uploadMaterialToGoogleDrive(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<DriveUploadResult> {
  let token = getDriveAccessToken();
  let email = 'igisubizoacademy@gmail.com';

  if (!token) {
    const authRes = await authorizeDriveAccount();
    token = authRes.accessToken;
    email = authRes.email || email;
  }

  onProgress?.(10);
  const folderId = await ensureFolderId(token);

  onProgress?.(20);
  // Initiate resumable upload session so large books/PDFs upload reliably
  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink,size',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': file.type || 'application/octet-stream',
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify({
        name: file.name,
        parents: [folderId],
      }),
    },
  );

  if (!initRes.ok) {
    const errText = await initRes.text();
    throw new Error(`Drive upload initiation failed: ${errText}`);
  }

  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('Google Drive did not return a resumable upload location.');
  }

  onProgress?.(45);
  const uploadRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Drive file upload failed: ${errText}`);
  }

  const uploaded = (await uploadRes.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
    size?: string;
  };

  onProgress?.(85);
  // Grant read access via link so teachers can open/read the material
  await fetch(
    `https://www.googleapis.com/drive/v3/files/${uploaded.id}/permissions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    },
  );

  onProgress?.(100);
  return {
    fileId: uploaded.id,
    fileName: uploaded.name || file.name,
    webViewLink:
      uploaded.webViewLink ||
      `https://drive.google.com/file/d/${uploaded.id}/view`,
    fileSizeLabel: formatBytes(file.size),
    accountEmail: email,
  };
}

export async function deleteFileFromGoogleDrive(fileId: string): Promise<void> {
  let token = getDriveAccessToken();
  if (!token) {
    const authRes = await authorizeDriveAccount();
    token = authRes.accessToken;
  }

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok && res.status !== 404) {
    throw new Error('Failed to remove file from Google Drive.');
  }
}
