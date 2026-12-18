let row = day.sessions.get(sessionIndex);
			if (!row) {
				row = {counts:[0,0,0], results:[0,0,0,0], last:at};
				day.sessions.set(sessionIndex,row);
			}
			row.last = Math.max(at,row.last);
			row.counts[type]++;
			if (type===1) row.results[[1,2,3].includes(event[4])?event[4]:0]++;
