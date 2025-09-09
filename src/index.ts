import { Context, Schema } from 'koishi';

declare module 'koishi' {
  interface Context {
    game_data_query: GameDataQueryService;
  }
}

// 配置接口
export interface Config {
  databasePath: string;
}

// 默认配置
export const Config: Schema<Config> = Schema.object({
  databasePath: Schema.string().description('游戏数据库文件路径').default('./game_data.db'),
});

// 定义查询结果类型接口
interface PlayerProfile {
  Id: number;
  UserName: string;
}

interface WinLossRecord {
  TotalWin: number;
  TotalLose: number;
}

// 核心服务类
class GameDataQueryService {
  private db: any;

  constructor(private ctx: Context, private config: Config) {
    this.initializeDatabase();
  }

  // 初始化数据库连接
  initializeDatabase() {
    try {
      // 使用 better-sqlite3
      const Database = require('better-sqlite3');
      this.db = new Database(this.config.databasePath);
      this.ctx.logger.info('游戏数据库连接成功');
    } catch (err) {
      this.ctx.logger.error('游戏数据库连接失败: ' + err.message);
    }
  }

  // 根据用户名查询玩家数据
  async queryDataByUserName(UserName: string): Promise<string> {
    if (!this.db) {
      return '数据库未正确初始化，请联系管理员。';
    }

    try {
      // 在 exvs2ob_card_profile 表中查询用户ID
      const profileSql = `SELECT Id FROM exvs2ob_card_profile WHERE UserName = ?`;
      const profileStmt = this.db.prepare(profileSql);
      const profileResult: PlayerProfile = profileStmt.get(UserName);

      if (!profileResult) {
        return `未找到用户名为 "${UserName}" 的玩家数据。`;
      }

      const Id = profileResult.Id;

      // 在 exvs2ob_battle_win_loss_record 表中查询胜败记录
      const recordSql = `SELECT TotalWin, TotalLose FROM exvs2ob_battle_win_loss_record WHERE Id = ?`;
      const recordStmt = this.db.prepare(recordSql);
      const recordResult: WinLossRecord = recordStmt.get(Id);

      if (!recordResult) {
        return `找到了玩家 "${UserName}"，但没有找到对应的胜败记录。`;
      }

      // 计算胜率
      const totalWin = recordResult.TotalWin;
      const totalLose = recordResult.TotalLose;
      const totalGames = totalWin + totalLose;
      const winRate = totalGames > 0 ? (totalWin / totalGames * 100).toFixed(2) : '0.00';

      // 返回格式化结果
      return `玩家 "${UserName}" 的战绩：
胜场: ${totalWin}
负场: ${totalLose}
总场次: ${totalGames}
胜率: ${winRate}%`;

    } catch (error) {
      this.ctx.logger.error('查询过程中出错: ' + error.message);
      return '查询过程中出现错误，请联系管理员。';
    }
  }
}

// 插件的主函数
export function apply(ctx: Context, config: Config) {
  // 注册服务
  ctx.game_data_query = new GameDataQueryService(ctx, config);

  // 注册查询命令 
  ctx.command('查询 <UserName:text>', '根据玩家用户名查询数据')
    .action(async ({ session }, UserName) => {
      if (!UserName) {
        return '请提供玩家的用户名。例如：查询 PlayerName';
      }

      // 调用服务中的方法进行查询
      const result = await ctx.game_data_query.queryDataByUserName(UserName);
      return result;
    });
}