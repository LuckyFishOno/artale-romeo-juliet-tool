import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

// 部署時用 VITE_SERVER_URL 指定後端網址；本機開發預設連同一台機器的 3001 port
const SERVER_URL = import.meta.env.VITE_SERVER_URL || `${window.location.protocol}//${window.location.hostname}:3001`;
const socket = io(SERVER_URL);
const NAME_STORAGE_KEY = 'artale_rj_player_name';

const createEmptyGrid = () => Array(10).fill(null).map(() => Array(4).fill(null));

export default function App() {
  const [roomId, setRoomId] = useState('');
  const [inputRoomId, setInputRoomId] = useState(() => new URLSearchParams(window.location.search).get('room') || '');
  const [role, setRole] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [playerName, setPlayerName] = useState(() => localStorage.getItem(NAME_STORAGE_KEY) || '');
  const [connected, setConnected] = useState(socket.connected);

  const [players, setPlayers] = useState([]);
  const [grid, setGrid] = useState(createEmptyGrid());
  const [roleInfo, setRoleInfo] = useState({});

  // 斷線重連時用來自動回到原本房間
  const sessionRef = useRef({ roomId: '', playerName: '' });
  useEffect(() => {
    sessionRef.current = { roomId, playerName: playerName.trim() };
  }, [roomId, playerName]);

  useEffect(() => {
    // 🌟 消除瀏覽器預設白邊
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.style.backgroundColor = '#0f172a';

    // 🌟 終極殺手鐧：強制解除 React 預設 #root 的寬度限制，消滅左右兩條線！
    const rootEl = document.getElementById('root');
    if (rootEl) {
      rootEl.style.maxWidth = '100%';
      rootEl.style.margin = '0';
      rootEl.style.padding = '0';
      rootEl.style.width = '100%';
    }


    const enterRoom = (data) => {
      setRoomId(data.roomId); setRole(data.role); setIsHost(data.isHost);
      window.history.replaceState({}, '', `?room=${data.roomId}`);
    };
    socket.on('room_created', enterRoom);
    socket.on('room_joined', enterRoom);

    socket.on('room_state_update', (data) => {
      setPlayers(data.players);
      setGrid(data.grid);
      setRoleInfo(data.roleInfo || {});
    });

    socket.on('connect', () => {
      setConnected(true);
      const { roomId: currentRoom, playerName: currentName } = sessionRef.current;
      if (currentRoom && currentName) {
        socket.emit('join_room', { roomId: currentRoom, playerName: currentName });
      }
    });
    socket.on('disconnect', () => setConnected(false));

    socket.on('promoted_to_host', () => {
      setIsHost(true);
      alert('⚠️ 原房主已離開，系統已將您升級為新房主！');
    });
    
    socket.on('error', (msg) => alert(msg));

    // 重新整理時：網址有房號、也記得名字，就直接回到房間
    const roomFromUrl = new URLSearchParams(window.location.search).get('room');
    const savedName = localStorage.getItem(NAME_STORAGE_KEY);
    if (roomFromUrl && savedName) {
      socket.emit('join_room', { roomId: roomFromUrl, playerName: savedName });
    }

    return () => {
      ['room_created', 'room_joined', 'room_state_update', 'connect', 'disconnect', 'error', 'promoted_to_host']
        .forEach(evt => socket.off(evt));
    };
  }, []);

  // 狀態以伺服器為準：送出後等 room_state_update 回來再更新畫面
  const handleCellClick = (row, col) => {
    if (!roomId || !role || !connected) return;
    const owner = grid[row][col];
    if (owner && owner !== role) return; // 別人的平台，直接跳過
    socket.emit('color_cell', { roomId, row, col });
  };

  const rememberName = () => localStorage.setItem(NAME_STORAGE_KEY, playerName.trim());

  const handleCreateRoom = () => {
    if (!playerName.trim()) return alert('請先輸入你的名字！');
    rememberName();
    socket.emit('create_room', { playerName: playerName.trim() });
  };

  const handleJoinClick = () => {
    if (!playerName.trim()) return alert('請先輸入你的名字！');
    let codeToJoin = inputRoomId.trim();
    try {
      const parsedUrl = new URL(codeToJoin);
      const urlRoom = parsedUrl.searchParams.get('room');
      if (urlRoom) codeToJoin = urlRoom; 
    } catch {
      // 不是網址就直接當作房號
    }

    if (codeToJoin) {
      rememberName();
      socket.emit('join_room', { roomId: codeToJoin, playerName: playerName.trim() });
    } else {
      alert('請輸入有效的房號！');
    }
  };

  const handleColorChange = (e) => {
    const newColor = e.target.value;
    socket.emit('change_color', { roomId, color: newColor });
  };

  const handleCopyLink = () => {
    const link = `${window.location.origin}${window.location.pathname}?room=${roomId}`;
    navigator.clipboard.writeText(link).then(() => alert('✅ 房間連結已複製！'))
      .catch(() => alert('複製失敗，請手動複製網址列。'));
  };

  const myData = players.find(p => p.role === role);
  const myColor = myData ? myData.color : '#ffffff';
  const onlineRoles = new Set(players.map(p => p.role));
  const myFloors = grid.filter(row => row.includes(role)).length;

  if (!roomId) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: '#0f172a', color: '#f8fafc', padding: '40px 20px', boxSizing: 'border-box', fontFamily: 'sans-serif' }}>
        <div style={{ maxWidth: '400px', margin: '0 auto' }}>
          <h2 style={{ textAlign: 'center', color: '#38bdf8' }}>Artale - Romeo & Juliet 輔助程式</h2>
          
          <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#1e293b', borderRadius: '8px', border: '1px solid #334155' }}>
            <p style={{ margin: '0 0 10px 0', fontWeight: 'bold' }}>1. 請先輸入你的名字：</p>
            <input 
              value={playerName} 
              onChange={e => setPlayerName(e.target.value)} 
              placeholder="最多 20 字元" 
              maxLength={20} 
              style={{ padding: '10px', width: '100%', boxSizing: 'border-box', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#f8fafc', fontSize: '24px', fontWeight: 'bold' }}
            />
          </div>

          <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#1e293b', borderRadius: '8px', border: '1px solid #059669' }}>
            <p style={{ margin: '0 0 10px 0', fontWeight: 'bold', color: '#34d399' }}>2. 加入已有房間：</p>
            <input 
              value={inputRoomId} 
              onChange={e => setInputRoomId(e.target.value)} 
              placeholder="輸入房號或貼上網址" 
              style={{ padding: '12px', width: '100%', boxSizing: 'border-box', marginBottom: '10px', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#f8fafc', fontSize: '18px' }}
            />
            <button type="button" onClick={handleJoinClick} style={{ padding: '12px', width: '100%', cursor: 'pointer', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '4px', fontSize: '18px', fontWeight: 'bold' }}>
              加入房間
            </button>
          </div>
          
          <hr style={{ margin: '30px 0', borderTop: '1px dashed #475569' }}/>
          
          <div>
            <p style={{ margin: '0 0 10px 0', fontWeight: 'bold', color: '#94a3b8' }}>或者，你也可以：</p>
            <button type="button" onClick={handleCreateRoom} style={{ padding: '10px 16px', width: '100%', cursor: 'pointer', backgroundColor: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', fontSize: '16px' }}>
              建立新房間 (成為房主)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0f172a', color: '#f8fafc', padding: '40px 20px', boxSizing: 'border-box', fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {!connected && (
        <div style={{ width: '100%', maxWidth: '500px', marginBottom: '12px', padding: '10px', backgroundColor: '#7c2d12', color: '#fed7aa', borderRadius: '8px', textAlign: 'center', fontWeight: 'bold', boxSizing: 'border-box' }}>
          ⚠️ 與伺服器斷線，正在重新連線…
        </div>
      )}
      
      <div style={{ 
        width: '100%', 
        maxWidth: '500px', 
        backgroundColor: '#1e293b', 
        border: '2px solid #3b82f6', 
        borderRadius: '16px', 
        padding: '30px 20px', 
        boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center',
        boxSizing: 'border-box'
      }}>
        
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px', marginBottom: '25px', width: '100%' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
            房號: <strong style={{ color: '#38bdf8' }}>{roomId}</strong> | 
            玩家: <span style={{ color: myColor, textShadow: '0 0 5px rgba(0,0,0,0.5)' }}>{playerName}</span> {isHost && '(房主)'}
          </h3>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', backgroundColor: '#0f172a', border: '1px solid #334155', padding: '6px 10px', borderRadius: '6px' }}>
              <span style={{ fontSize: '14px', color: '#cbd5e1' }}>自訂顏色:</span>
              <input 
                type="color" 
                value={myColor} 
                onChange={handleColorChange} 
                style={{ cursor: 'pointer', border: 'none', padding: '0', width: '25px', height: '25px', backgroundColor: 'transparent' }}
              />
            </div>

            <button type="button" onClick={handleCopyLink} style={{ padding: '8px 14px', cursor: 'pointer', backgroundColor: '#334155', color: '#f8fafc', border: '1px solid #475569', borderRadius: '6px', fontWeight: 'bold' }}>
              🔗 複製邀請連結
            </button>

            {/* 👇 加入了 confirm 確認視窗的邏輯 */}
            <button 
              type="button" 
              onClick={() => {
                if (window.confirm('確定要離開並重設嗎？')) {
                  window.location.href = window.location.origin + window.location.pathname;
                }
              }} 
              style={{ padding: '8px 14px', cursor: 'pointer', backgroundColor: '#f43f5e', color: 'white', border: 'none', borderRadius: '6px', fontWeight: 'bold' }}
            >
              🚫 重設/離開
            </button>
          </div>
        </div>
        
        <div style={{ width: '100%', marginBottom: '30px', padding: '15px', backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '8px', boxSizing: 'border-box' }}>
          <h4 style={{ margin: '0 0 10px 0', color: '#cbd5e1' }}>目前玩家列表：</h4>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {players.map((p, index) => (
              <li key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <span style={{ fontWeight: 'bold', color: '#94a3b8' }}>{index + 1}.</span> 
                <span>{p.name}</span>
                {p.isHost && (
                  <span style={{ fontSize: '11px', color: '#fbbf24', border: '1px solid #fbbf24', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                    房主
                  </span>
                )}
                <div style={{ width: '15px', height: '15px', backgroundColor: p.color, borderRadius: '3px', border: '1px solid #cbd5e1' }}></div>
                {p.id === socket.id && <span style={{ fontSize: '12px', color: '#64748b' }}>(你)</span>}
              </li>
            ))}
          </ul>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
          {isHost && (
            <button type="button" onClick={() => socket.emit('clear_grid', { roomId })} style={{ marginBottom: '20px', padding: '10px 20px', cursor: 'pointer', backgroundColor: '#7f1d1d', color: '#fecaca', border: '1px solid #ef4444', borderRadius: '6px', fontWeight: 'bold', transition: '0.2s' }}>
              🗑️ 清空全部格子
            </button>
          )}
          
          <p style={{ margin: '0 0 12px 0', color: '#94a3b8', fontSize: '14px', textAlign: 'center' }}>
            點你在這層的平台；別人標過的平台不用再試。已標記 {myFloors} / 10 層
          </p>

          <div style={{ display: 'flex' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginRight: '10px' }}>
              {grid.map((_, rIdx) => (
                <div key={`label-${rIdx}`} style={{ height: '50px', width: '35px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', fontSize: '14px', color: grid[rIdx].includes(role) ? '#34d399' : '#94a3b8', fontWeight: 'bold' }}>
                  L{10 - rIdx}
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 50px)', gap: '4px' }}>
              {grid.map((rowArr, rIdx) =>
                rowArr.map((cellValue, cIdx) => {
                  const owner = cellValue ? (players.find(p => p.role === cellValue) || roleInfo[cellValue]) : null;
                  const bgColor = owner ? owner.color : '#334155';
                  const isOffline = cellValue && !onlineRoles.has(cellValue);
                  const displayName = owner ? owner.name : '';
                  const isOthers = cellValue && cellValue !== role;

                  return (
                    <div
                      key={`${rIdx}-${cIdx}`}
                      title={owner ? `${owner.name}${isOffline ? '（離線）' : ''}` : ''}
                      onClick={() => handleCellClick(rIdx, cIdx)}
                      style={{
                        position: 'relative', width: '50px', height: '50px', boxSizing: 'border-box',
                        border: cellValue === role ? '2px solid #f8fafc' : `1px ${isOffline ? 'dashed #cbd5e1' : 'solid #475569'}`,
                        backgroundColor: bgColor, cursor: isOthers ? 'not-allowed' : 'pointer', borderRadius: '4px',
                        opacity: isOffline ? 0.45 : 1,
                        boxShadow: cellValue ? 'inset 0 0 10px rgba(0,0,0,0.4)' : 'none'
                      }}
                    >
                      {displayName && (
                        <div style={{
                          position: 'absolute', bottom: '2px', left: '2px', right: '2px',
                          color: 'white', fontSize: '11px', textAlign: 'center',
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                          textShadow: '0px 0px 3px rgba(0,0,0,0.9)' 
                        }}>
                          {displayName}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}